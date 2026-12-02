import React, { useEffect, useState } from 'react';
import { Loader2, Search } from 'lucide-react';
import { ArticleCard } from '../components/ArticleCard';
import { useLanguage } from '../contexts/LanguageContext';
import { BD_DISTRICTS, NEWS_CATEGORIES } from '../shared/bangladeshData';
import type { Article, PublicBootstrapData } from '../types/news';

interface SearchPageProps {
  data: PublicBootstrapData;
}

const TRENDING_KEYWORDS_BN = ['ঢাকা', 'অর্থনীতি', 'রপ্তানি', 'ক্রিকেট', 'মেট্রোরেল', 'চট্টগ্রাম', 'জলবায়ু', 'শিক্ষা'];
const TRENDING_KEYWORDS_EN = ['Dhaka', 'Economy', 'Export', 'Cricket', 'Metro Rail', 'Chattogram', 'Climate', 'Education'];

export const SearchPage: React.FC<SearchPageProps> = ({ data }) => {
  const { lang, t, num } = useLanguage();
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('all');
  const [district, setDistrict] = useState('');
  const [publisher, setPublisher] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [results, setResults] = useState<Article[]>(data.articles);
  const [loading, setLoading] = useState(false);
  const [page, setPage] = useState(1);
  const pageSize = 12;

  const runSearch = async (overrideQ?: string) => {
    const targetQ = overrideQ !== undefined ? overrideQ : query;
    setLoading(true);
    setPage(1);
    try {
      const params = new URLSearchParams();
      if (targetQ.trim()) params.set('q', targetQ.trim());
      if (category !== 'all') params.set('category', category);
      if (district) params.set('district', district);
      if (publisher) params.set('publisher', publisher);
      if (dateFrom) params.set('dateFrom', dateFrom);

      const res = await fetch(`/api/news/search?${params.toString()}`);
      const json = await res.json();
      setResults(json.results || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      void runSearch();
    }, 220);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, category, district, publisher, dateFrom]);

  const visibleResults = results.slice(0, page * pageSize);
  const trendingKeywords = lang === 'en' ? TRENDING_KEYWORDS_EN : TRENDING_KEYWORDS_BN;

  return (
    <main className="max-w-7xl mx-auto px-4 py-8 space-y-6">
      <div className="border-b border-slate-200 dark:border-slate-800 pb-5">
        <h1 className="text-2xl md:text-3xl font-bold text-slate-900 dark:text-white mb-2">
          {t('উন্নত সংবাদ অনুসন্ধান (বাংলা ও ইংরেজি)', 'Advanced News Search (Bangla & English)')}
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          {t(
            'বাংলা বানানের সাধারণ ভিন্নতা (যেমন য/জ, শ/ষ/স, ঈ/ই) সহ শিরোনাম, প্রকাশক, জেলা ও তারিখ অনুযায়ী খুঁজুন।',
            'Search across headlines, publishers, districts, and dates with automatic Bangla & English matching.'
          )}
        </p>
      </div>

      {/* Live Search Form */}
      <div className="bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-5 space-y-4">
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <label htmlFor="news-search-input" className="sr-only">
              {t('সংবাদ অনুসন্ধান', 'Search News')}
            </label>
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" aria-hidden="true" />
            <input
              id="news-search-input"
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t('শিরোনাম, বিষয়, জেলা বা প্রকাশকের নাম লিখুন...', 'Enter headline, topic, district, or publisher...')}
              className="w-full pl-10 pr-4 py-2.5 text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md focus:outline-none focus:ring-2 focus:ring-[#0B192C]"
            />
          </div>
          <button
            type="button"
            onClick={() => void runSearch()}
            className="px-5 py-2.5 text-sm font-semibold text-white bg-[#0B192C] hover:bg-[#C8102E] rounded-md transition-colors whitespace-nowrap"
          >
            {t('খুঁজুন', 'Search')}
          </button>
        </div>

        {/* Trending Keywords */}
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="font-semibold text-slate-600 dark:text-slate-400">
            {t('জনপ্রিয় অনুসন্ধান:', 'Trending Searches:')}
          </span>
          {trendingKeywords.map((kw) => (
            <button
              key={kw}
              type="button"
              onClick={() => setQuery(kw)}
              className="px-2.5 py-1 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded hover:border-[#C8102E] text-slate-700 dark:text-slate-300"
            >
              {kw}
            </button>
          ))}
        </div>

        {/* Filter Controls */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-2 border-t border-slate-200 dark:border-slate-800">
          <div>
            <label htmlFor="search-cat" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              {t('বিভাগ', 'Category')}
            </label>
            <select
              id="search-cat"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded"
            >
              <option value="all">{t('সকল বিভাগ', 'All Categories')}</option>
              {NEWS_CATEGORIES.filter((c) => c.id !== 'latest' && c.id !== 'top').map((c) => (
                <option key={c.id} value={c.id}>
                  {lang === 'en' ? c.nameEn : c.nameBn}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="search-dist" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              {t('জেলা', 'District')}
            </label>
            <select
              id="search-dist"
              value={district}
              onChange={(e) => setDistrict(e.target.value)}
              className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded"
            >
              <option value="">{t('সকল জেলা', 'All Districts')}</option>
              {BD_DISTRICTS.map((d) => (
                <option key={d.id} value={d.id}>
                  {lang === 'en' ? d.nameEn : d.nameBn}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="search-pub" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              {t('প্রকাশক', 'Publisher')}
            </label>
            <select
              id="search-pub"
              value={publisher}
              onChange={(e) => setPublisher(e.target.value)}
              className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded"
            >
              <option value="">{t('সকল প্রকাশক', 'All Publishers')}</option>
              {data.publishers.map((p) => (
                <option key={p.id} value={p.id}>
                  {lang === 'en' ? p.name : p.name_bn}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="search-date" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              {t('তারিখ থেকে', 'Date From')}
            </label>
            <input
              id="search-date"
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded"
            />
          </div>
        </div>
      </div>

      {/* Results Header */}
      <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-400 tabular-nums">
        <span>
          {t(
            `ফলাফল: ${num(results.length)}টি প্রতিবেদন পাওয়া গেছে`,
            `Results: ${num(results.length)} articles found`
          )}
        </span>
        {loading && (
          <span className="inline-flex items-center gap-1.5">
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
            <span>{t('খোঁজা হচ্ছে...', 'Searching...')}</span>
          </span>
        )}
      </div>

      {results.length === 0 ? (
        <div className="p-10 text-center border border-slate-200 dark:border-slate-800 rounded-lg">
          <p className="text-slate-600 dark:text-slate-400">
            {t('কোনো সংবাদ পাওয়া যায়নি। অনুগ্রহ করে ভিন্ন কীওয়ার্ড বা ফিল্টার ব্যবহার করুন।', 'No articles found. Try different keywords or filters.')}
          </p>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {visibleResults.map((art) => (
              <ArticleCard key={art.id} article={art} />
            ))}
          </div>
          {visibleResults.length < results.length && (
            <div className="text-center pt-4">
              <button
                type="button"
                onClick={() => setPage((p) => p + 1)}
                className="px-6 py-2.5 text-sm font-semibold border border-slate-300 dark:border-slate-700 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                {t(
                  `আরও ফলাফল দেখুন (${num(results.length - visibleResults.length)}টি বাকি)`,
                  `Load More Results (${num(results.length - visibleResults.length)} remaining)`
                )}
              </button>
            </div>
          )}
        </>
      )}
    </main>
  );
};
