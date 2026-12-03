import React, { useEffect, useMemo, useState } from 'react';
import { ArrowRight, ExternalLink, Layers, MapPin, Megaphone, Radio, Sparkles, TrendingUp } from 'lucide-react';
import { AdSlotBanner } from '../components/AdSlotBanner';
import { ArticleCard } from '../components/ArticleCard';
import { LiveSearchBriefing } from '../components/LiveSearchBriefing';
import { PublisherLogoSlider } from '../components/PublisherLogoSlider';
import { useLanguage } from '../contexts/LanguageContext';
import { BD_DISTRICTS, BD_DIVISIONS, NEWS_CATEGORIES } from '../shared/bangladeshData';
import {
  EDUCATION_SUBTOPICS,
  parseHomepageSections,
  TECH_SUBTOPICS,
} from '../shared/platformHelpers';
import type { Article, PublicBootstrapData } from '../types/news';
import { navigateTo, trackLinkClick } from '../utils/clientApi';

interface HomePageProps {
  data: PublicBootstrapData;
  activeCategory?: string;
}

export const HomePage: React.FC<HomePageProps> = ({ data, activeCategory }) => {
  const { articles, publishers, coverageStats, ads, promoCampaigns, settings, categories } = data;
  const { lang, t, num, formatTime } = useLanguage();
  const [moreArticles, setMoreArticles] = useState<Article[]>([]);
  const [morePage, setMorePage] = useState(1);
  const [moreHasMore, setMoreHasMore] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);

  // Category subtopic filter (Technology & Education deep discovery)
  const [activeSubtopic, setActiveSubtopic] = useState<string>('all');
  const [subtopicArticles, setSubtopicArticles] = useState<Article[] | null>(null);
  const [loadingSubtopic, setLoadingSubtopic] = useState(false);

  useEffect(() => {
    setActiveSubtopic('all');
    setSubtopicArticles(null);
  }, [activeCategory]);

  const effectiveCategories = useMemo(
    () => (categories && categories.length > 0 ? categories : NEWS_CATEGORIES),
    [categories]
  );

  const catLookup = useMemo(
    () => new Map(effectiveCategories.map((c) => [c.id, lang === 'en' ? c.nameEn : c.nameBn])),
    [effectiveCategories, lang]
  );

  const articlesPerPage = Math.max(6, Math.min(36, Number(settings.articles_per_page || 12) || 12));

  // If browsing a dedicated category view
  const isCategoryView = Boolean(activeCategory && activeCategory !== 'latest' && activeCategory !== 'top');
  const currentCatMeta = effectiveCategories.find((c) => c.id === activeCategory || c.slug === activeCategory);

  const subtopicsForCategory = useMemo(() => {
    if (currentCatMeta?.id === 'technology') return TECH_SUBTOPICS;
    if (currentCatMeta?.id === 'education') return EDUCATION_SUBTOPICS;
    return [];
  }, [currentCatMeta]);

  useEffect(() => {
    if (!isCategoryView || !currentCatMeta || activeSubtopic === 'all') {
      setSubtopicArticles(null);
      return;
    }
    let active = true;
    setLoadingSubtopic(true);
    fetch(
      `/api/news/latest?category=${encodeURIComponent(currentCatMeta.id)}&subtopic=${encodeURIComponent(activeSubtopic)}&limit=36&mode=all`
    )
      .then((res) => (res.ok ? res.json() : null))
      .then((json: { items?: Article[] } | null) => {
        if (!active) return;
        setSubtopicArticles(json?.items || []);
      })
      .catch(() => {
        if (active) setSubtopicArticles(null);
      })
      .finally(() => {
        if (active) setLoadingSubtopic(false);
      });
    return () => {
      active = false;
    };
  }, [isCategoryView, currentCatMeta, activeSubtopic]);

  const filteredForCategory = useMemo(() => {
    if (!isCategoryView) return articles;
    if (activeSubtopic !== 'all' && subtopicArticles !== null) {
      return subtopicArticles;
    }
    const base = articles.filter((a) => a.category_id === activeCategory || a.category_id === currentCatMeta?.id);
    if (activeSubtopic !== 'all') {
      return base.filter((a) => a.subtopic === activeSubtopic);
    }
    return base;
  }, [articles, isCategoryView, activeCategory, currentCatMeta, activeSubtopic, subtopicArticles]);

  const leadArticle = useMemo(() => {
    const preferredOrder = new Set([
      'pub_prothomalo',
      'pub_channeli',
      'pub_banglatribune',
      'pub_dhakatribune',
      'pub_dailystar',
      'pub_bbc_bengali',
      'pub_sarabangla',
    ]);
    return (
      articles.find((a) => a.is_featured && Boolean(a.image_url) && !a.image_broken) ||
      articles.find((a) => preferredOrder.has(a.publisher_id) && Boolean(a.image_url) && !a.image_broken) ||
      articles.find((a) => Boolean(a.image_url) && !a.image_broken) ||
      articles[0]
    );
  }, [articles]);

  const secondaryFeatured = useMemo(() => {
    const picked: Article[] = [];
    const usedPublishers = new Set<string>();
    if (leadArticle) usedPublishers.add(leadArticle.publisher_id);

    for (const art of articles) {
      if (art.id === leadArticle?.id) continue;
      if (art.image_url && !art.image_broken && !usedPublishers.has(art.publisher_id)) {
        picked.push(art);
        usedPublishers.add(art.publisher_id);
        if (picked.length === 4) return picked;
      }
    }
    for (const art of articles) {
      if (art.id === leadArticle?.id || picked.some((p) => p.id === art.id)) continue;
      picked.push(art);
      if (picked.length === 4) break;
    }
    return picked;
  }, [articles, leadArticle]);

  const chronologicalLatest = useMemo(() => {
    const sorted = [...articles]
      .filter((a) => a.id !== leadArticle?.id)
      .sort((a, b) => new Date(b.published_at).getTime() - new Date(a.published_at).getTime());
    const diversified: Article[] = [];
    const perPubCount = new Map<string, number>();
    for (const art of sorted) {
      const count = perPubCount.get(art.publisher_id) || 0;
      if (count >= 2) continue;
      diversified.push(art);
      perPubCount.set(art.publisher_id, count + 1);
      if (diversified.length === 9) break;
    }
    return diversified.length > 0 ? diversified : sorted.slice(0, 9);
  }, [articles, leadArticle]);

  const mostRead = useMemo(
    () => [...articles].sort((a, b) => b.view_count - a.view_count).slice(0, 6),
    [articles]
  );
  const mostShared = useMemo(
    () => [...articles].sort((a, b) => b.share_count - a.share_count).slice(0, 5),
    [articles]
  );

  const multiSourceClusters = useMemo(() => {
    const grouped = new Map<string, typeof articles>();
    for (const art of articles) {
      if (!art.cluster_id) continue;
      const list = grouped.get(art.cluster_id) || [];
      list.push(art);
      grouped.set(art.cluster_id, list);
    }
    return Array.from(grouped.entries())
      .filter(([, list]) => list.length > 1)
      .slice(0, 2);
  }, [articles]);

  const trendingTopics = useMemo(() => {
    const counts = new Map<string, number>();
    for (const a of articles) {
      counts.set(a.category_id, (counts.get(a.category_id) || 0) + 1);
    }
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([cid, cnt]) => ({
        id: cid,
        label: catLookup.get(cid) || cid,
        count: cnt,
      }));
  }, [articles, catLookup]);

  const categorySections = [
    { id: 'bangladesh', title: t('বাংলাদেশের খবর', 'Bangladesh News'), cats: ['bangladesh'] },
    { id: 'politics', title: t('রাজনীতি', 'Politics'), cats: ['politics'] },
    { id: 'economy', title: t('অর্থনীতি ও বাণিজ্য', 'Economy & Business'), cats: ['economy'] },
    { id: 'international', title: t('আন্তর্জাতিক', 'World News'), cats: ['international'] },
    { id: 'sports', title: t('খেলাধুলা', 'Sports'), cats: ['sports'] },
    { id: 'entertainment', title: t('বিনোদন ও সংস্কৃতি', 'Entertainment & Culture'), cats: ['entertainment'] },
    { id: 'technology', title: t('প্রযুক্তি, এআই ও বিজ্ঞান', 'Technology, AI & Science'), cats: ['technology'] },
    { id: 'education_health', title: t('শিক্ষা, গবেষণা ও স্বাস্থ্য', 'Education, Research & Health'), cats: ['education', 'health'] },
    { id: 'districts_opinion', title: t('৬৪ জেলা ও মতামত', '64 Districts & Opinion'), cats: ['districts', 'opinion', 'crime'] },
  ];

  const loadMoreFromAllPublishers = async () => {
    setLoadingMore(true);
    try {
      const nextPage = moreArticles.length === 0 ? 2 : morePage + 1;
      const res = await fetch(`/api/news/latest?page=${nextPage}&limit=${articlesPerPage}&mode=all`);
      if (res.ok) {
        const json = (await res.json()) as { items: Article[]; page: number; hasMore: boolean };
        setMoreArticles((prev) => [...prev, ...json.items]);
        setMorePage(json.page);
        setMoreHasMore(json.hasMore);
      }
    } finally {
      setLoadingMore(false);
    }
  };

  if (isCategoryView && currentCatMeta) {
    return (
      <main className="max-w-7xl mx-auto px-4 py-8 space-y-6">
        <div className="border-b border-slate-200 dark:border-slate-800 pb-4 flex flex-wrap items-end justify-between gap-4">
          <div>
            <nav aria-label={t('ব্রেডক্রাম্ব', 'Breadcrumb')} className="text-xs text-slate-500 dark:text-slate-400 mb-1">
              <a
                href="/"
                onClick={(e) => {
                  e.preventDefault();
                  navigateTo('/');
                }}
                className="hover:text-[var(--brand-accent)]"
              >
                {t('প্রচ্ছদ', 'Home')}
              </a>{' '}
              / <span>{lang === 'en' ? currentCatMeta.nameEn : currentCatMeta.nameBn}</span>
            </nav>
            <h1 className="text-2xl md:text-3xl font-bold text-slate-900 dark:text-white">
              {lang === 'en'
                ? `${currentCatMeta.nameEn} (${currentCatMeta.nameBn})`
                : `${currentCatMeta.nameBn} (${currentCatMeta.nameEn})`}
            </h1>
          </div>
          <span className="text-xs font-medium text-slate-500 dark:text-slate-400 tabular-nums">
            {t(`মোট ${num(filteredForCategory.length)}টি প্রতিবেদন`, `Total ${num(filteredForCategory.length)} reports`)}
          </span>
        </div>

        {/* Technology & Education Subtopic Filter Chips */}
        {subtopicsForCategory.length > 0 && (
          <div
            role="tablist"
            aria-label={t('উপ-বিষয় ফিল্টার', 'Subtopic filter')}
            className="flex flex-wrap items-center gap-2 pb-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeSubtopic === 'all'}
              onClick={() => setActiveSubtopic('all')}
              className={`px-3.5 py-1.5 text-xs font-semibold rounded-md border transition-colors cursor-pointer ${
                activeSubtopic === 'all'
                  ? 'bg-[var(--brand-primary)] text-white border-[var(--brand-primary)]'
                  : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-[var(--brand-accent)]'
              }`}
            >
              {t('সকল বিষয়', 'All Topics')}
            </button>
            {subtopicsForCategory.map((sub) => (
              <button
                key={sub.id}
                type="button"
                role="tab"
                aria-selected={activeSubtopic === sub.id}
                onClick={() => setActiveSubtopic(sub.id)}
                className={`px-3.5 py-1.5 text-xs font-semibold rounded-md border transition-colors cursor-pointer ${
                  activeSubtopic === sub.id
                    ? 'bg-[var(--brand-accent)] text-white border-[var(--brand-accent)]'
                    : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-[var(--brand-accent)]'
                }`}
              >
                {lang === 'en' ? sub.nameEn : sub.nameBn}
              </button>
            ))}
          </div>
        )}

        <AdSlotBanner placementId="category_page_banner" ads={ads} />

        {loadingSubtopic ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {[1, 2, 3, 4, 5, 6].map((n) => (
              <div key={n} className="h-64 rounded-lg bg-slate-100 dark:bg-slate-800 animate-pulse" />
            ))}
          </div>
        ) : filteredForCategory.length === 0 ? (
          <div className="p-10 text-center border border-slate-200 dark:border-slate-800 rounded-lg space-y-3">
            <p className="text-slate-600 dark:text-slate-400">
              {t('এই বিভাগে বা উপ-বিষয়ে এখনো কোনো অনুমোদিত সংবাদ নেই।', 'No published news in this category or subtopic yet.')}
            </p>
            <div className="flex items-center justify-center gap-3">
              {activeSubtopic !== 'all' && (
                <button
                  type="button"
                  onClick={() => setActiveSubtopic('all')}
                  className="px-4 py-2 text-xs font-semibold border border-slate-300 dark:border-slate-700 rounded-md"
                >
                  {t('সকল বিষয় দেখুন', 'Show All Subtopics')}
                </button>
              )}
              <button
                type="button"
                onClick={() => navigateTo('/')}
                className="px-4 py-2 text-xs font-semibold text-white bg-[var(--brand-primary)] rounded-md"
              >
                {t('প্রচ্ছদে ফিরে যান', 'Back to Home')}
              </button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredForCategory.map((art) => (
              <ArticleCard
                key={art.id}
                article={art}
                categoryLabel={catLookup.get(art.category_id)}
              />
            ))}
          </div>
        )}
      </main>
    );
  }

  const allPublisherMorePreview =
    moreArticles.length > 0 ? moreArticles : articles.slice(12, 12 + articlesPerPage);

  const homepageSectionPlan = parseHomepageSections(settings.homepage_sections_json);

  const renderSectionById = (sectionId: string): React.ReactNode => {
    switch (sectionId) {
      case 'logo_slider':
        return <PublisherLogoSlider key="logo_slider" publishers={publishers} settings={settings} />;

      case 'quick_actions':
        return (
          <section
            key="quick_actions"
            aria-label={t('দ্রুত সংবাদ ও বিজ্ঞাপন নেভিগেশন', 'Quick Editorial & Advertising Actions')}
            className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-900/75 px-5 py-4 flex flex-wrap items-center justify-between gap-3"
          >
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={() => navigateTo(promoCampaigns[0]?.target_path || '/districts')}
                className="group inline-flex items-center gap-2 px-4 py-2.5 text-xs sm:text-sm font-semibold text-white bg-[var(--brand-primary)] hover:opacity-95 dark:bg-slate-800 dark:hover:bg-slate-700 rounded-lg shadow-xs transition-all duration-200 hover:-translate-y-0.5 cursor-pointer"
              >
                <MapPin className="w-4 h-4 text-[var(--brand-accent)] shrink-0" aria-hidden="true" />
                <span>
                  {promoCampaigns.length > 0 && promoCampaigns[0].promo_banner_text
                    ? promoCampaigns[0].promo_banner_text
                    : t('৬৪ জেলার সর্বশেষ খবর', '64 Districts News')}
                </span>
                <ArrowRight className="w-3.5 h-3.5 opacity-75 group-hover:translate-x-0.5 transition-transform" aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={() => navigateTo('/latest-news')}
                className="group inline-flex items-center gap-2 px-4 py-2.5 text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-100 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:border-[var(--brand-accent)] hover:text-[var(--brand-accent)] dark:hover:text-rose-400 rounded-lg shadow-xs transition-all duration-200 hover:-translate-y-0.5 cursor-pointer"
              >
                <Radio className="w-4 h-4 text-[var(--brand-accent)] shrink-0" aria-hidden="true" />
                <span>{t('সর্বশেষ লাইভ ফিড', 'Latest Live Feed')}</span>
                <ArrowRight className="w-3.5 h-3.5 opacity-60 group-hover:translate-x-0.5 transition-transform" aria-hidden="true" />
              </button>
            </div>

            <button
              type="button"
              onClick={() => navigateTo('/advertise')}
              className="group inline-flex items-center gap-2 px-4 py-2.5 text-xs sm:text-sm font-semibold text-[var(--brand-accent)] dark:text-rose-400 bg-rose-50/90 dark:bg-rose-950/30 border border-rose-200/80 dark:border-rose-800/60 hover:bg-[var(--brand-accent)] hover:text-white dark:hover:bg-[var(--brand-accent)] dark:hover:text-white rounded-lg shadow-xs transition-all duration-200 hover:-translate-y-0.5 cursor-pointer"
            >
              <Megaphone className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{t('বিজ্ঞাপন ও স্পন্সরশিপ', 'Advertise With Us')}</span>
              <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" aria-hidden="true" />
            </button>
          </section>
        );

      case 'coverage_stats':
        if (!coverageStats) return null;
        return (
          <section
            key="coverage_stats"
            aria-label={t('সংবাদ সংগ্রহের প্রকৃত পরিসংখ্যান', 'Live News Collection Statistics')}
            className="rounded-xl border border-slate-200 dark:border-slate-800 bg-gradient-to-b from-slate-50/90 to-white dark:from-slate-900/90 dark:to-slate-950 p-5 md:p-6 space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200/80 dark:border-slate-800">
              <h2 className="text-base md:text-lg font-bold text-[var(--brand-primary)] dark:text-white">
                {t('লাইভ কভারেজ ও প্ল্যাটফর্ম পরিসংখ্যান', 'Live Coverage & Platform Metrics')}
              </h2>
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                {t('তাৎক্ষণিক সংগৃহীত প্রকৃত তথ্য', 'Real-time verified aggregation data')}
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
              {[
                { label: t('সংযুক্ত সংবাদমাধ্যম', 'Connected Publishers'), val: coverageStats.totalConnectedPublishers },
                { label: t('সচল ও যাচাইকৃত সূত্র', 'Healthy Verified Feeds'), val: coverageStats.activeHealthySources },
                { label: t('আজকের সংগৃহীত সংবাদ', 'Collected Today'), val: coverageStats.newsCollectedToday },
                { label: t('সর্বশেষ ২৪ ঘণ্টায়', 'Last 24 Hours'), val: coverageStats.latestUpdatesLast24h },
                { label: t('সংবাদ বিভাগ', 'News Categories'), val: coverageStats.availableCategories },
              ].map((stat) => (
                <div
                  key={stat.label}
                  className="px-4 py-3.5 rounded-lg border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xs flex items-center justify-between gap-2"
                >
                  <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                    {stat.label}
                  </span>
                  <span className="text-lg font-bold font-mono-tabular text-[var(--brand-primary)] dark:text-white">
                    {num(stat.val)}
                  </span>
                </div>
              ))}
            </div>
          </section>
        );

      case 'hero':
        return (
          <React.Fragment key="hero">
            {leadArticle && (
              <section aria-label={t('আজকের প্রধান ও সর্বশেষ সংবাদ', 'Lead & Latest News')} className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
                <div className="lg:col-span-7 flex flex-col">
                  <ArticleCard
                    article={leadArticle}
                    variant="lead"
                    categoryLabel={catLookup.get(leadArticle.category_id)}
                  />
                </div>

                <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 flex flex-col">
                  <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800 mb-2">
                    <h2 className="text-lg font-bold text-[var(--brand-primary)] dark:text-white">
                      {t('সর্বশেষ সংবাদ (সময়ানুক্রমিক)', 'Latest News (Chronological)')}
                    </h2>
                    <button
                      type="button"
                      onClick={() => navigateTo('/latest-news')}
                      className="text-xs font-semibold text-[var(--brand-accent)] hover:underline whitespace-nowrap"
                    >
                      {t('সম্পূর্ণ লাইভ ফিড →', 'Full Live Feed →')}
                    </button>
                  </div>
                  <div className="divide-y divide-slate-100 dark:divide-slate-800 flex-1 overflow-y-auto max-h-[460px]">
                    {chronologicalLatest.map((item) => (
                      <ArticleCard key={item.id} article={item} variant="compact" />
                    ))}
                  </div>
                </div>
              </section>
            )}

            {secondaryFeatured.length > 0 && (
              <section aria-label={t('আজকের প্রধান খবর', "Today's Top Stories")}>
                <div className="flex items-center justify-between mb-4 pb-2 border-b border-slate-200 dark:border-slate-800">
                  <h2 className="text-xl font-bold text-slate-900 dark:text-white">
                    {t('আজকের প্রধান খবর', "Today's Top Stories")}
                  </h2>
                  <button
                    type="button"
                    onClick={() => navigateTo('/latest-news')}
                    className="text-xs font-semibold text-[var(--brand-accent)] hover:underline"
                  >
                    {t('সব সর্বশেষ সংবাদ →', 'All Latest News →')}
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
                  {secondaryFeatured.map((art) => (
                    <ArticleCard
                      key={art.id}
                      article={art}
                      categoryLabel={catLookup.get(art.category_id)}
                    />
                  ))}
                </div>
              </section>
            )}

            <AdSlotBanner placementId="homepage_hero_ad" ads={ads} />
          </React.Fragment>
        );

      case 'live_search':
        return (
          <React.Fragment key="live_search">
            <LiveSearchBriefing />
            <AdSlotBanner placementId="top_header_banner" ads={ads} compact />
          </React.Fragment>
        );

      case 'multi_source':
        if (multiSourceClusters.length === 0) return null;
        return (
          <section
            key="multi_source"
            aria-label={t('একাধিক মাধ্যমে একই সংবাদ তুলনা', 'Multi-Source Story Comparison')}
            className="border border-slate-200 dark:border-slate-800 rounded-lg p-5 md:p-6 bg-white dark:bg-slate-900"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 mb-5 border-b border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <Layers className="w-5 h-5 text-[var(--brand-accent)]" aria-hidden="true" />
                <h2 className="text-xl font-bold text-slate-900 dark:text-white">
                  {t('একই ঘটনা, একাধিক সংবাদমাধ্যমের দৃষ্টিভঙ্গি', 'One Story, Multiple Publisher Perspectives')}
                </h2>
              </div>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                {t('উৎস তুলনা ও তথ্য যাচাই', 'Source Comparison & Fact Check')}
              </span>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {multiSourceClusters.map(([clusterId, items]) => {
                const lead = items[0];
                return (
                  <div
                    key={clusterId}
                    className="p-4 rounded-lg bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 flex flex-col justify-between"
                  >
                    <div>
                      <div className="text-xs font-semibold text-[var(--brand-primary)] dark:text-slate-300 mb-1.5">
                        {t(
                          `${num(items.length)}টি স্বাধীন উৎস থেকে সংগৃহীত`,
                          `Collected from ${num(items.length)} independent sources`
                        )}
                      </div>
                      <h3 className="text-base font-bold text-slate-900 dark:text-white mb-2 headline-balance">
                        <a
                          href={`/article/${lead.id}`}
                          onClick={(e) => {
                            e.preventDefault();
                            navigateTo(`/article/${lead.id}`);
                          }}
                          className="hover:text-[var(--brand-accent)]"
                        >
                          {lead.cluster_topic_title || lead.title}
                        </a>
                      </h3>
                      {lead.cluster_conflict_summary && (
                        <p className="text-xs text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 rounded p-2.5 mb-3 leading-relaxed">
                          {t('তথ্যের তুলনামূলক পার্থক্য:', 'Comparative Differences:')} {lead.cluster_conflict_summary}
                        </p>
                      )}
                    </div>

                    <div className="space-y-2 mt-2">
                      {items.map((src) => (
                        <div
                          key={src.id}
                          className="flex items-center justify-between gap-3 text-xs py-1.5 border-t border-slate-200 dark:border-slate-800"
                        >
                          <div className="min-w-0">
                            <span className="font-bold text-slate-800 dark:text-slate-200 mr-2">
                              {src.publisher_name}:
                            </span>
                            <a
                              href={`/article/${src.id}`}
                              onClick={(e) => {
                                e.preventDefault();
                                navigateTo(`/article/${src.id}`);
                              }}
                              className="text-slate-600 dark:text-slate-400 hover:underline truncate"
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
                            className="text-[var(--brand-accent)] font-medium shrink-0 inline-flex items-center gap-1"
                          >
                            <span>{t('মূল লিংক', 'Original')}</span>
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        );

      case 'category_sections':
        return (
          <div key="category_sections" className="grid grid-cols-1 lg:grid-cols-12 gap-8">
            <div className="lg:col-span-8 space-y-10">
              {categorySections.map((sec, sIdx) => {
                const items = articles.filter((a) => sec.cats.includes(a.category_id)).slice(0, 4);
                if (items.length === 0) return null;
                return (
                  <React.Fragment key={sec.id}>
                    <section aria-label={sec.title}>
                      <div className="flex flex-wrap items-center justify-between gap-2 mb-4 pb-2 border-b border-slate-200 dark:border-slate-800">
                        <div className="flex items-center gap-2">
                          <h2 className="text-xl font-bold text-slate-900 dark:text-white">{sec.title}</h2>
                          {(sec.id === 'technology' || sec.id === 'education_health') && (
                            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-950/60 px-2 py-0.5 rounded">
                              <Sparkles className="w-3 h-3" aria-hidden="true" />
                              <span>{t('উপ-বিষয় সমৃদ্ধ', 'Subtopic Tracked')}</span>
                            </span>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => navigateTo(`/category/${sec.cats[0]}`)}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--brand-accent)] hover:underline whitespace-nowrap"
                        >
                          <span>{t('আরও পড়ুন', 'Read More')}</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                        {items.map((art) => (
                          <ArticleCard
                            key={art.id}
                            article={art}
                            categoryLabel={catLookup.get(art.category_id)}
                          />
                        ))}
                      </div>
                    </section>
                    {sIdx === 1 && <AdSlotBanner placementId="between_news_cards" ads={ads} />}
                  </React.Fragment>
                );
              })}
            </div>

            <aside className="lg:col-span-4 space-y-6">
              <AdSlotBanner placementId="homepage_sidebar_ad" ads={ads} compact />

              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5">
                <div className="flex items-center gap-2 pb-3 mb-3 border-b border-slate-200 dark:border-slate-800">
                  <TrendingUp className="w-4 h-4 text-[var(--brand-accent)]" aria-hidden="true" />
                  <h2 className="text-base font-bold text-slate-900 dark:text-white">
                    {t('আজকের সর্বাধিক পঠিত', "Today's Most Read")}
                  </h2>
                </div>
                <ol className="space-y-3">
                  {mostRead.map((item, index) => (
                    <li key={item.id} className="flex items-start gap-3 pb-3 border-b border-slate-100 dark:border-slate-800 last:border-b-0 last:pb-0">
                      <span className="font-mono-tabular text-lg font-bold text-slate-400 dark:text-slate-500 leading-none mt-0.5">
                        {num(index + 1)}
                      </span>
                      <div className="min-w-0">
                        <a
                          href={`/article/${item.id}`}
                          onClick={(e) => {
                            e.preventDefault();
                            navigateTo(`/article/${item.id}`);
                          }}
                          className="text-sm font-semibold text-slate-900 dark:text-slate-100 hover:text-[var(--brand-accent)] leading-snug block"
                        >
                          {item.title}
                        </a>
                        <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                          {item.publisher_name} · {formatTime(item.published_at, 'short')}
                        </span>
                      </div>
                    </li>
                  ))}
                </ol>
              </div>

              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5">
                <h2 className="text-base font-bold text-slate-900 dark:text-white pb-3 mb-3 border-b border-slate-200 dark:border-slate-800">
                  {t('ট্রেন্ডিং বিষয় ও বিভাগ', 'Trending Topics & Categories')}
                </h2>
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {trendingTopics.map((topic) => (
                    <button
                      key={topic.id}
                      type="button"
                      onClick={() => navigateTo(`/category/${topic.id}`)}
                      className="w-full py-2.5 flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-slate-300 hover:text-[var(--brand-accent)] transition-colors"
                    >
                      <span>{topic.label}</span>
                      <span className="font-mono-tabular text-slate-500">
                        {num(topic.count)}{t('টি', '')}
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5">
                <div className="flex items-center justify-between pb-3 mb-3 border-b border-slate-200 dark:border-slate-800">
                  <div className="flex items-center gap-2">
                    <MapPin className="w-4 h-4 text-[var(--brand-accent)]" aria-hidden="true" />
                    <h2 className="text-base font-bold text-slate-900 dark:text-white">
                      {t('৬৪ জেলার সংবাদ', '64 Districts News')}
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => navigateTo('/districts')}
                    className="text-xs font-semibold text-[var(--brand-accent)] hover:underline"
                  >
                    {t('সকল জেলা', 'All Districts')}
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-2 mb-3">
                  {BD_DIVISIONS.map((div) => (
                    <button
                      key={div.id}
                      type="button"
                      onClick={() => navigateTo(`/districts?division=${div.id}`)}
                      className="text-left px-3 py-2 text-xs font-semibold bg-slate-50 dark:bg-slate-800/70 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200 rounded transition-colors"
                    >
                      {lang === 'en' ? div.nameEn : div.nameBn}
                    </button>
                  ))}
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {t(
                    `মোট ${num(BD_DISTRICTS.length)}টি জেলার যাচাইকৃত অবস্থানভিত্তিক সংবাদ।`,
                    `Verified location-tagged news across ${num(BD_DISTRICTS.length)} districts.`
                  )}
                </p>
              </div>

              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5">
                <h2 className="text-base font-bold text-slate-900 dark:text-white pb-3 mb-3 border-b border-slate-200 dark:border-slate-800">
                  {t('সবচেয়ে আলোচিত ও শেয়ারকৃত', 'Most Discussed & Shared')}
                </h2>
                <div className="space-y-2.5">
                  {mostShared.map((item) => (
                    <a
                      key={item.id}
                      href={`/article/${item.id}`}
                      onClick={(e) => {
                        e.preventDefault();
                        navigateTo(`/article/${item.id}`);
                      }}
                      className="block text-sm font-medium text-slate-800 dark:text-slate-200 hover:text-[var(--brand-accent)] pb-2 border-b border-slate-100 dark:border-slate-800 last:border-b-0 last:pb-0"
                    >
                      {item.title}
                    </a>
                  ))}
                </div>
              </div>
            </aside>
          </div>
        );

      case 'more_publishers':
        if (allPublisherMorePreview.length === 0) return null;
        return (
          <section key="more_publishers" aria-label={t('সকল প্রকাশকের আরও সংবাদ', 'More From All Publishers')} className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-xl md:text-2xl font-bold text-slate-900 dark:text-white">
                  {t('সকল প্রকাশকের আরও সংবাদ', 'More News From All Publishers')}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {t(
                    'দেশের সকল সংযুক্ত সংবাদমাধ্যম থেকে ক্রমাগত সংগৃহীত প্রতিবেদন',
                    'Continuously collected coverage from connected national, online, and regional outlets'
                  )}
                </p>
              </div>
              <button
                type="button"
                onClick={() => navigateTo('/latest-news')}
                className="text-xs font-semibold text-[var(--brand-accent)] hover:underline whitespace-nowrap"
              >
                {t('সম্পূর্ণ সর্বশেষ ফিড দেখুন →', 'Open Complete Latest Feed →')}
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {allPublisherMorePreview.map((art) => (
                <ArticleCard
                  key={art.id}
                  article={art}
                  categoryLabel={catLookup.get(art.category_id)}
                />
              ))}
            </div>

            {moreHasMore && (
              <div className="flex justify-center pt-2">
                <button
                  type="button"
                  disabled={loadingMore}
                  onClick={() => void loadMoreFromAllPublishers()}
                  className="px-6 py-2.5 text-sm font-semibold text-white bg-[var(--brand-primary)] hover:bg-[var(--brand-accent)] rounded-md transition-colors disabled:opacity-60"
                >
                  {loadingMore
                    ? t('আরও সংবাদ লোড হচ্ছে...', 'Loading more news...')
                    : t('আরও সংবাদ লোড করুন', 'Load More News')}
                </button>
              </div>
            )}
          </section>
        );

      case 'breaking_ticker':
      default:
        return null;
    }
  };

  return (
    <main className="max-w-7xl mx-auto px-4 py-6 space-y-10">
      {homepageSectionPlan.filter((s) => s.enabled).map((s) => renderSectionById(s.id))}
      <AdSlotBanner placementId="footer_advertisement" ads={ads} />
    </main>
  );
};
