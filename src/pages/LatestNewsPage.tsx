import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Clock, ExternalLink, Image as ImageIcon, RefreshCw, Search } from 'lucide-react';
import { ArticleCard } from '../components/ArticleCard';
import { useLanguage } from '../contexts/LanguageContext';
import { BD_DISTRICTS, NEWS_CATEGORIES } from '../shared/bangladeshData';
import { EDUCATION_SUBTOPICS, TECH_SUBTOPICS } from '../shared/platformHelpers';
import type { Article, PublicBootstrapData } from '../types/news';
import { navigateTo } from '../utils/clientApi';

interface LatestNewsPageProps {
  data: PublicBootstrapData;
}

type FeedMode = 'latest' | 'breaking' | 'most_read' | 'trending' | 'all' | 'district';

export const LatestNewsPage: React.FC<LatestNewsPageProps> = ({ data }) => {
  const { lang, t, num, formatTime } = useLanguage();
  const [mode, setMode] = useState<FeedMode>('latest');
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('all');
  const [subtopic, setSubtopic] = useState('');
  const [publisher, setPublisher] = useState('');
  const [district, setDistrict] = useState('');
  const [hasImage, setHasImage] = useState(false);

  const [items, setItems] = useState<Article[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [lastUpdatedIso, setLastUpdatedIso] = useState(() => new Date().toISOString());

  const sentinelRef = useRef<HTMLDivElement | null>(null);

  const effectiveCategories = useMemo(
    () => (data.categories && data.categories.length > 0 ? data.categories : NEWS_CATEGORIES),
    [data.categories]
  );

  const catLookup = useMemo(
    () => new Map(effectiveCategories.map((c) => [c.id, lang === 'en' ? c.nameEn : c.nameBn])),
    [effectiveCategories, lang]
  );
  const districtLookup = useMemo(
    () => new Map(BD_DISTRICTS.map((d) => [d.id, lang === 'en' ? d.nameEn : d.nameBn])),
    [lang]
  );

  const availableSubtopics = useMemo(() => {
    if (category === 'technology') return TECH_SUBTOPICS;
    if (category === 'education') return EDUCATION_SUBTOPICS;
    return [];
  }, [category]);

  useEffect(() => {
    if (category !== 'technology' && category !== 'education') {
      setSubtopic('');
    }
  }, [category]);

  const fetchFeed = useCallback(
    async (targetPage: number, append: boolean) => {
      if (append) setLoadingMore(true);
      else setLoading(true);

      try {
        const params = new URLSearchParams({
          page: String(targetPage),
          limit: '18',
          mode,
        });
        if (category && category !== 'all') params.set('category', category);
        if (subtopic) params.set('subtopic', subtopic);
        if (publisher) params.set('publisher', publisher);
        if (district) params.set('district', district);
        if (hasImage) params.set('hasImage', 'true');
        if (query.trim()) params.set('q', query.trim());

        const res = await fetch(`/api/news/latest?${params.toString()}`);
        if (!res.ok) return;
        const json = (await res.json()) as {
          items: Article[];
          total: number;
          page: number;
          hasMore: boolean;
        };
        setItems((prev) => (append ? [...prev, ...json.items] : json.items));
        setTotal(json.total);
        setPage(json.page);
        setHasMore(json.hasMore);
        setLastUpdatedIso(new Date().toISOString());
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [mode, category, subtopic, publisher, district, hasImage, query]
  );

  useEffect(() => {
    document.title = t('সর্বশেষ সংবাদ লাইভ ফিড | NEXT NEWS BD', 'Latest News Live Feed | NEXT NEWS BD');
    void fetchFeed(1, false);
  }, [fetchFeed, t]);

  useEffect(() => {
    if (!autoRefresh) return;
    const timer = setInterval(() => {
      if (page === 1) {
        void fetchFeed(1, false);
      }
    }, 45 * 1000);
    return () => clearInterval(timer);
  }, [autoRefresh, page, fetchFeed]);

  useEffect(() => {
    const el = sentinelRef.current;
    if (!el || !hasMore || loadingMore || loading) return;

    const obs = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting && hasMore && !loadingMore) {
          void fetchFeed(page + 1, true);
        }
      },
      { rootMargin: '220px' }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, [hasMore, loadingMore, loading, page, fetchFeed]);

  const modes: Array<{ id: FeedMode; label: string }> = [
    { id: 'latest', label: t('সর্বশেষ সংবাদ', 'Latest News') },
    { id: 'breaking', label: t('ব্রেকিং নিউজ', 'Breaking News') },
    { id: 'most_read', label: t('সর্বাধিক পঠিত', 'Most Read') },
    { id: 'trending', label: t('ট্রেন্ডিং', 'Trending') },
    { id: 'all', label: t('সকল প্রকাশক', 'All Publishers') },
    { id: 'district', label: t('৬৪ জেলার খবর', 'District News') },
  ];

  const activeCount = data.coverageStats?.activeHealthySources || data.publishers.length;

  return (
    <main className="max-w-7xl mx-auto px-4 py-8 space-y-6">
      <div className="border-b border-slate-200 dark:border-slate-800 pb-5 flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-bold text-[var(--brand-accent)] dark:text-rose-400 mb-1">
            {t(
              `সময়ানুক্রমিক জাতীয় সংবাদ ড্যাশবোর্ড · ${num(activeCount)}টি সচল সংবাদমাধ্যম`,
              `Chronological National News Dashboard · ${num(activeCount)} Active Publishers`
            )}
          </p>
          <h1 className="text-2xl md:text-3xl font-bold text-slate-900 dark:text-white headline-balance">
            {t('সর্বশেষ সংবাদ (Latest News Feed)', 'Latest News Feed')}
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 tabular-nums flex items-center gap-2">
            <Clock className="w-3.5 h-3.5" aria-hidden="true" />
            <span>
              {t('সর্বশেষ হালনাগাদ:', 'Last Updated:')} {formatTime(lastUpdatedIso, 'full')}
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300 px-3 py-2 bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md cursor-pointer">
            <input
              type="checkbox"
              checked={autoRefresh}
              onChange={(e) => setAutoRefresh(e.target.checked)}
              className="accent-[var(--brand-accent)]"
            />
            <span>{t('স্বয়ংক্রিয় রিফ্রেশ (৪৫সে.)', 'Auto Refresh (45s)')}</span>
          </label>
          <button
            type="button"
            onClick={() => void fetchFeed(1, false)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[var(--brand-primary)] hover:bg-[var(--brand-accent)] rounded-md transition-colors whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>{t('এখনই রিফ্রেশ', 'Refresh Now')}</span>
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 dark:border-slate-800 pb-3" role="tablist" aria-label={t('সংবাদ ধারা ফিল্টার', 'Feed Mode Filter')}>
        {modes.map((m) => (
          <button
            key={m.id}
            type="button"
            role="tab"
            aria-selected={mode === m.id}
            onClick={() => setMode(m.id)}
            className={`px-4 py-2 text-xs font-bold rounded-md transition-colors whitespace-nowrap shrink-0 ${
              mode === m.id
                ? 'bg-[var(--brand-accent)] text-white'
                : 'bg-slate-100 dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800'
            }`}
          >
            {m.label}
          </button>
        ))}
      </div>

      <div className="p-4 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-center">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t('শিরোনাম বা বিষয় খুঁজুন...', 'Search headlines or topics...')}
              aria-label={t('সর্বশেষ সংবাদে খুঁজুন', 'Search in latest news')}
              className="w-full pl-9 pr-3 py-2 text-xs bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md"
            />
          </div>

          <select
            aria-label={t('বিভাগ ফিল্টার', 'Filter by category')}
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="px-3 py-2 text-xs bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md"
          >
            <option value="all">{t('সকল বিভাগ', 'All Categories')}</option>
            {effectiveCategories.filter((c) => c.id !== 'latest' && c.id !== 'top' && c.isVisible !== false).map((c) => (
              <option key={c.id} value={c.id}>
                {lang === 'en' ? c.nameEn : c.nameBn}
              </option>
            ))}
          </select>

          <select
            aria-label={t('প্রকাশক ফিল্টার', 'Filter by publisher')}
            value={publisher}
            onChange={(e) => setPublisher(e.target.value)}
            className="px-3 py-2 text-xs bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md"
          >
            <option value="">{t('সকল সংবাদমাধ্যম', 'All Publishers')}</option>
            {data.publishers.map((p) => (
              <option key={p.id} value={p.id}>
                {lang === 'en' ? `${p.name} (${p.name_bn})` : `${p.name_bn} (${p.name})`}
              </option>
            ))}
          </select>

          <select
            aria-label={t('জেলা ফিল্টার', 'Filter by district')}
            value={district}
            onChange={(e) => setDistrict(e.target.value)}
            className="px-3 py-2 text-xs bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md"
          >
            <option value="">{t('সকল জেলা (৬৪ জেলা)', 'All Districts (64)')}</option>
            {BD_DISTRICTS.map((d) => (
              <option key={d.id} value={d.id}>
                {lang === 'en' ? d.nameEn : d.nameBn}
              </option>
            ))}
          </select>

          <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300 px-3 py-2 bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md cursor-pointer">
            <input
              type="checkbox"
              checked={hasImage}
              onChange={(e) => setHasImage(e.target.checked)}
              className="accent-[var(--brand-accent)]"
            />
            <ImageIcon className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
            <span>{t('শুধুমাত্র মূল ছবিযুক্ত', 'With Original Photo Only')}</span>
          </label>
        </div>

        {availableSubtopics.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
            <span className="text-[11px] font-bold text-slate-500 mr-1">{t('উপ-বিষয়:', 'Subtopic:')}</span>
            <button
              type="button"
              onClick={() => setSubtopic('')}
              className={`px-2.5 py-1 text-[11px] font-semibold rounded border ${
                !subtopic
                  ? 'bg-[var(--brand-primary)] text-white border-[var(--brand-primary)]'
                  : 'bg-white dark:bg-slate-950 text-slate-600 dark:text-slate-300 border-slate-300 dark:border-slate-700'
              }`}
            >
              {t('সকল', 'All')}
            </button>
            {availableSubtopics.map((sub) => (
              <button
                key={sub.id}
                type="button"
                onClick={() => setSubtopic(sub.id)}
                className={`px-2.5 py-1 text-[11px] font-semibold rounded border ${
                  subtopic === sub.id
                    ? 'bg-[var(--brand-accent)] text-white border-[var(--brand-accent)]'
                    : 'bg-white dark:bg-slate-950 text-slate-600 dark:text-slate-300 border-slate-300 dark:border-slate-700'
                }`}
              >
                {lang === 'en' ? sub.nameEn : sub.nameBn}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-400 tabular-nums">
        <span>
          {t(
            `প্রদর্শিত: ${num(items.length)} / মোট ${num(total)}টি সংবাদ`,
            `Showing ${num(items.length)} of ${num(total)} articles`
          )}
        </span>
        {(query || category !== 'all' || subtopic || publisher || district || hasImage) && (
          <button
            type="button"
            onClick={() => {
              setQuery('');
              setCategory('all');
              setSubtopic('');
              setPublisher('');
              setDistrict('');
              setHasImage(false);
            }}
            className="text-[var(--brand-accent)] font-semibold hover:underline"
          >
            {t('ফিল্টার রিসেট করুন', 'Reset Filters')}
          </button>
        )}
      </div>

      {loading && items.length === 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {[1, 2, 3, 4, 5, 6].map((n) => (
            <div key={n} className="h-72 rounded-lg bg-slate-100 dark:bg-slate-800 animate-pulse" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="p-10 text-center border border-slate-200 dark:border-slate-800 rounded-lg space-y-3">
          <p className="text-sm text-slate-600 dark:text-slate-400">
            {t('নির্বাচিত ফিল্টারের সাথে কোনো সংবাদ পাওয়া যায়নি।', 'No news found matching the selected filters.')}
          </p>
          <button
            type="button"
            onClick={() => {
              setMode('latest');
              setCategory('all');
              setSubtopic('');
              setPublisher('');
              setDistrict('');
              setHasImage(false);
              setQuery('');
            }}
            className="px-4 py-2 text-xs font-semibold text-white bg-[var(--brand-primary)] rounded-md"
          >
            {t('সকল সর্বশেষ সংবাদ দেখুন', 'Show All Latest News')}
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {items.map((art) => {
            const catName = catLookup.get(art.category_id);
            const distName = art.district_id ? districtLookup.get(art.district_id) : null;
            const label = distName ? `${catName || ''} · ${distName}` : catName;
            return <ArticleCard key={art.id} article={art} categoryLabel={label} />;
          })}
        </div>
      )}

      <div ref={sentinelRef} className="pt-4 flex flex-col items-center justify-center gap-3">
        {hasMore && (
          <button
            type="button"
            disabled={loadingMore}
            onClick={() => void fetchFeed(page + 1, true)}
            className="px-6 py-2.5 text-sm font-semibold text-white bg-[var(--brand-primary)] hover:bg-[var(--brand-accent)] rounded-md transition-colors disabled:opacity-60"
          >
            {loadingMore ? t('আরও সংবাদ লোড হচ্ছে...', 'Loading more news...') : t('আরও সংবাদ লোড করুন', 'Load More News')}
          </button>
        )}
        {!hasMore && items.length > 0 && (
          <p className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-2">
            <span>{t('এই ফিল্টারের সব সংবাদ দেখানো হয়েছে।', 'All articles matching this filter are shown.')}</span>
            <a
              href="/sources"
              onClick={(e) => {
                e.preventDefault();
                navigateTo('/sources');
              }}
              className="text-[var(--brand-accent)] font-semibold hover:underline inline-flex items-center gap-1"
            >
              <span>{t('সব সংবাদমাধ্যম দেখুন', 'View All Publishers')}</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          </p>
        )}
      </div>
    </main>
  );
};
