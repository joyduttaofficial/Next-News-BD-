import React, { useMemo, useState } from 'react';
import { ArrowRight, ExternalLink, Layers, MapPin, Megaphone, Radio, TrendingUp } from 'lucide-react';
import { AdSlotBanner } from '../components/AdSlotBanner';
import { ArticleCard } from '../components/ArticleCard';
import { LiveSearchBriefing } from '../components/LiveSearchBriefing';
import { PublisherLogoSlider } from '../components/PublisherLogoSlider';
import { useLanguage } from '../contexts/LanguageContext';
import { BD_DISTRICTS, BD_DIVISIONS, NEWS_CATEGORIES } from '../shared/bangladeshData';
import type { Article, PublicBootstrapData } from '../types/news';
import { navigateTo, trackLinkClick } from '../utils/clientApi';

interface HomePageProps {
  data: PublicBootstrapData;
  activeCategory?: string;
}

export const HomePage: React.FC<HomePageProps> = ({ data, activeCategory }) => {
  const { articles, publishers, coverageStats, ads, promoCampaigns, settings } = data;
  const { lang, t, num, formatTime } = useLanguage();
  const [moreArticles, setMoreArticles] = useState<Article[]>([]);
  const [morePage, setMorePage] = useState(1);
  const [moreHasMore, setMoreHasMore] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);

  const catLookup = useMemo(
    () => new Map(NEWS_CATEGORIES.map((c) => [c.id, lang === 'en' ? c.nameEn : c.nameBn])),
    [lang]
  );

  // If browsing a dedicated category view
  const isCategoryView = Boolean(activeCategory && activeCategory !== 'latest' && activeCategory !== 'top');
  const currentCatMeta = NEWS_CATEGORIES.find((c) => c.id === activeCategory || c.slug === activeCategory);

  const filteredForCategory = useMemo(() => {
    if (!isCategoryView) return articles;
    return articles.filter((a) => a.category_id === activeCategory || a.category_id === currentCatMeta?.id);
  }, [articles, isCategoryView, activeCategory, currentCatMeta]);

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

    // First pass: pick distinct publishers with original images for visual variety
    for (const art of articles) {
      if (art.id === leadArticle?.id) continue;
      if (art.image_url && !art.image_broken && !usedPublishers.has(art.publisher_id)) {
        picked.push(art);
        usedPublishers.add(art.publisher_id);
        if (picked.length === 4) return picked;
      }
    }
    // Fallback fill if fewer than 4 distinct publishers have images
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
    { id: 'technology', title: t('প্রযুক্তি ও উদ্ভাবন', 'Technology & Innovation'), cats: ['technology'] },
    { id: 'education_health', title: t('শিক্ষা ও স্বাস্থ্য', 'Education & Health'), cats: ['education', 'health'] },
    { id: 'districts_opinion', title: t('৬৪ জেলা ও মতামত', '64 Districts & Opinion'), cats: ['districts', 'opinion', 'crime'] },
  ];

  const loadMoreFromAllPublishers = async () => {
    setLoadingMore(true);
    try {
      const nextPage = moreArticles.length === 0 ? 2 : morePage + 1;
      const res = await fetch(`/api/news/latest?page=${nextPage}&limit=12&mode=all`);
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
      <main className="max-w-7xl mx-auto px-4 py-8 space-y-8">
        <div className="border-b border-slate-200 dark:border-slate-800 pb-4 flex flex-wrap items-end justify-between gap-4">
          <div>
            <nav aria-label={t('ব্রেডক্রাম্ব', 'Breadcrumb')} className="text-xs text-slate-500 dark:text-slate-400 mb-1">
              <a
                href="/"
                onClick={(e) => {
                  e.preventDefault();
                  navigateTo('/');
                }}
                className="hover:text-[#C8102E]"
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

        <AdSlotBanner placementId="category_page_banner" ads={ads} />

        {filteredForCategory.length === 0 ? (
          <div className="p-10 text-center border border-slate-200 dark:border-slate-800 rounded-lg">
            <p className="text-slate-600 dark:text-slate-400 mb-3">
              {t('এই বিভাগে এখনো কোনো অনুমোদিত সংবাদ নেই।', 'No published news in this category yet.')}
            </p>
            <button
              type="button"
              onClick={() => navigateTo('/')}
              className="px-4 py-2 text-sm font-semibold text-white bg-[#0B192C] rounded-md"
            >
              {t('প্রচ্ছদে ফিরে যান', 'Back to Home')}
            </button>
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
    moreArticles.length > 0 ? moreArticles : articles.slice(12, 24);

  return (
    <main className="max-w-7xl mx-auto px-4 py-6 space-y-10">
      {/* PREMIUM ANIMATED PUBLISHER LOGO SLIDER (First Section on Home Page) */}
      <PublisherLogoSlider publishers={publishers} settings={settings} />

      {/* Front-Opening Editorial Action Bar (Replaces bulky top promo/ad boxes) */}
      <section
        aria-label={t('দ্রুত সংবাদ ও বিজ্ঞাপন নেভিগেশন', 'Quick Editorial & Advertising Actions')}
        className="flex flex-wrap items-center justify-between gap-2.5 pb-2 border-b border-slate-200/80 dark:border-slate-800/80"
      >
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => navigateTo(promoCampaigns[0]?.target_path || '/districts')}
            className="group inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-semibold text-white bg-[#0B192C] hover:bg-[#142c4d] dark:bg-slate-800 dark:hover:bg-slate-700 rounded-lg shadow-xs transition-all duration-200 hover:-translate-y-0.5 cursor-pointer"
          >
            <MapPin className="w-4 h-4 text-[#C8102E] shrink-0" aria-hidden="true" />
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
            className="group inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-100 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:border-[#C8102E] hover:text-[#C8102E] dark:hover:text-rose-400 rounded-lg shadow-xs transition-all duration-200 hover:-translate-y-0.5 cursor-pointer"
          >
            <Radio className="w-4 h-4 text-[#C8102E] shrink-0" aria-hidden="true" />
            <span>{t('সর্বশেষ লাইভ ফিড', 'Latest Live Feed')}</span>
            <ArrowRight className="w-3.5 h-3.5 opacity-60 group-hover:translate-x-0.5 transition-transform" aria-hidden="true" />
          </button>
        </div>

        <button
          type="button"
          onClick={() => navigateTo('/advertise')}
          className="group inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-semibold text-[#C8102E] dark:text-rose-400 bg-rose-50/90 dark:bg-rose-950/30 border border-rose-200/80 dark:border-rose-800/60 hover:bg-[#C8102E] hover:text-white dark:hover:bg-[#C8102E] dark:hover:text-white rounded-lg shadow-xs transition-all duration-200 hover:-translate-y-0.5 cursor-pointer"
        >
          <Megaphone className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{t('বিজ্ঞাপন ও স্পন্সরশিপ', 'Advertise With Us')}</span>
          <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" aria-hidden="true" />
        </button>
      </section>

      {/* REAL PUBLISHER COVERAGE STATS STRIP (Live Database Counts Only) */}
      {coverageStats && (
        <section
          aria-label={t('সংবাদ সংগ্রহের প্রকৃত পরিসংখ্যান', 'Live News Collection Statistics')}
          className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3"
        >
          {[
            { label: t('সংযুক্ত সংবাদমাধ্যম', 'Connected Publishers'), val: coverageStats.totalConnectedPublishers },
            { label: t('সচল ও যাচাইকৃত সূত্র', 'Healthy Verified Feeds'), val: coverageStats.activeHealthySources },
            { label: t('আজকের সংগৃহীত সংবাদ', 'Collected Today'), val: coverageStats.newsCollectedToday },
            { label: t('সর্বশেষ ২৪ ঘণ্টায়', 'Last 24 Hours'), val: coverageStats.latestUpdatesLast24h },
            { label: t('সংবাদ বিভাগ', 'News Categories'), val: coverageStats.availableCategories },
          ].map((stat) => (
            <div
              key={stat.label}
              className="px-4 py-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/70 flex items-center justify-between gap-2"
            >
              <span className="text-xs font-medium text-slate-600 dark:text-slate-400">
                {stat.label}
              </span>
              <span className="text-lg font-bold font-mono-tabular text-[#0B192C] dark:text-white">
                {num(stat.val)}
              </span>
            </div>
          ))}
        </section>
      )}

      {/* HERO 3-TIER SALIENCE SECTION */}
      {leadArticle && (
        <section aria-label={t('আজকের প্রধান ও সর্বশেষ সংবাদ', 'Lead & Latest News')} className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          {/* Dominant Lead Story (7 cols) */}
          <div className="lg:col-span-7 flex flex-col">
            <ArticleCard
              article={leadArticle}
              variant="lead"
              categoryLabel={catLookup.get(leadArticle.category_id)}
            />
          </div>

          {/* Right Column: Latest Chronological Updates (5 cols) */}
          <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 flex flex-col">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800 mb-2">
              <h2 className="text-lg font-bold text-[#0B192C] dark:text-white">
                {t('সর্বশেষ সংবাদ (সময়ানুক্রমিক)', 'Latest News (Chronological)')}
              </h2>
              <button
                type="button"
                onClick={() => navigateTo('/latest-news')}
                className="text-xs font-semibold text-[#C8102E] hover:underline whitespace-nowrap"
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

      {/* Secondary Featured Grid (Today's Major Headlines) */}
      {secondaryFeatured.length > 0 && (
        <section aria-label={t('আজকের প্রধান খবর', "Today's Top Stories")}>
          <div className="flex items-center justify-between mb-4 pb-2 border-b border-slate-200 dark:border-slate-800">
            <h2 className="text-xl font-bold text-slate-900 dark:text-white">
              {t('আজকের প্রধান খবর', "Today's Top Stories")}
            </h2>
            <button
              type="button"
              onClick={() => navigateTo('/latest-news')}
              className="text-xs font-semibold text-[#C8102E] hover:underline"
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

      {/* Homepage Hero Ad */}
      <AdSlotBanner placementId="homepage_hero_ad" ads={ads} />

      {/* LIVE GOOGLE SEARCH GROUNDING BRIEFING (gemini-4-hydrogen) */}
      <LiveSearchBriefing />

      {/* Relocated Leaderboard Ad Slot */}
      <AdSlotBanner placementId="top_header_banner" ads={ads} compact />

      {/* MULTI-SOURCE COMPARISON SPOTLIGHT */}
      {multiSourceClusters.length > 0 && (
        <section
          aria-label={t('একাধিক মাধ্যমে একই সংবাদ তুলনা', 'Multi-Source Story Comparison')}
          className="border border-slate-200 dark:border-slate-800 rounded-lg p-5 md:p-6 bg-white dark:bg-slate-900"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 mb-5 border-b border-slate-200 dark:border-slate-800">
            <div className="flex items-center gap-2">
              <Layers className="w-5 h-5 text-[#C8102E]" aria-hidden="true" />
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
                    <div className="text-xs font-semibold text-[#0B192C] dark:text-slate-300 mb-1.5">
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
                        className="hover:text-[#C8102E]"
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
                          className="text-[#C8102E] font-medium shrink-0 inline-flex items-center gap-1"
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
      )}

      {/* MAIN CONTENT + SIDEBAR GRID */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Category Sections (8 cols) */}
        <div className="lg:col-span-8 space-y-10">
          {categorySections.map((sec, sIdx) => {
            const items = articles.filter((a) => sec.cats.includes(a.category_id)).slice(0, 4);
            if (items.length === 0) return null;
            return (
              <React.Fragment key={sec.id}>
                <section aria-label={sec.title}>
                  <div className="flex items-center justify-between mb-4 pb-2 border-b border-slate-200 dark:border-slate-800">
                    <h2 className="text-xl font-bold text-slate-900 dark:text-white">{sec.title}</h2>
                    <button
                      type="button"
                      onClick={() => navigateTo(`/category/${sec.cats[0]}`)}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#C8102E] hover:underline whitespace-nowrap"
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

        {/* Right Editorial Sidebar (4 cols) */}
        <aside className="lg:col-span-4 space-y-6">
          <AdSlotBanner placementId="homepage_sidebar_ad" ads={ads} compact />

          {/* Most Read Today */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5">
            <div className="flex items-center gap-2 pb-3 mb-3 border-b border-slate-200 dark:border-slate-800">
              <TrendingUp className="w-4 h-4 text-[#C8102E]" aria-hidden="true" />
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
                      className="text-sm font-semibold text-slate-900 dark:text-slate-100 hover:text-[#C8102E] leading-snug block"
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

          {/* Trending Topics */}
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
                  className="w-full py-2.5 flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-slate-300 hover:text-[#C8102E] transition-colors"
                >
                  <span>{topic.label}</span>
                  <span className="font-mono-tabular text-slate-500">
                    {num(topic.count)}{t('টি', '')}
                  </span>
                </button>
              ))}
            </div>
          </div>

          {/* 64-District Quick Browser */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5">
            <div className="flex items-center justify-between pb-3 mb-3 border-b border-slate-200 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <MapPin className="w-4 h-4 text-[#C8102E]" aria-hidden="true" />
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  {t('৬৪ জেলার সংবাদ', '64 Districts News')}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => navigateTo('/districts')}
                className="text-xs font-semibold text-[#C8102E] hover:underline"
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

          {/* Most Shared */}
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
                  className="block text-sm font-medium text-slate-800 dark:text-slate-200 hover:text-[#C8102E] pb-2 border-b border-slate-100 dark:border-slate-800 last:border-b-0 last:pb-0"
                >
                  {item.title}
                </a>
              ))}
            </div>
          </div>
        </aside>
      </div>

      {/* MORE NEWS FROM ALL PUBLISHERS (Paginated Discovery Grid) */}
      {allPublisherMorePreview.length > 0 && (
        <section aria-label={t('সকল প্রকাশকের আরও সংবাদ', 'More From All Publishers')} className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-5">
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
              className="text-xs font-semibold text-[#C8102E] hover:underline whitespace-nowrap"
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
                className="px-6 py-2.5 text-sm font-semibold text-white bg-[#0B192C] hover:bg-[#C8102E] rounded-md transition-colors disabled:opacity-60"
              >
                {loadingMore
                  ? t('আরও সংবাদ লোড হচ্ছে...', 'Loading more news...')
                  : t('আরও সংবাদ লোড করুন', 'Load More News')}
              </button>
            </div>
          )}
        </section>
      )}

      {/* Footer Ad */}
      <AdSlotBanner placementId="footer_advertisement" ads={ads} />
    </main>
  );
};
