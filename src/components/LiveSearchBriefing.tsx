import React, { useState } from 'react';
import { ExternalLink, Globe, Loader2, Search } from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';
import { trackLinkClick } from '../utils/clientApi';

interface GroundedResponse {
  query: string;
  briefingBn: string;
  keyDevelopments: string[];
  sources: Array<{ title: string; url: string }>;
  generatedAt: string;
}

export const LiveSearchBriefing: React.FC = () => {
  const { lang, t, num, formatTime } = useLanguage();
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<GroundedResponse | null>(null);

  const presetTopics =
    lang === 'en'
      ? [
          'Bangladesh economy and export news today',
          'Dhaka weather and Metro Rail latest update',
          'Bangladesh national cricket team latest news',
          'Bangladesh technology and startup news',
        ]
      : [
          'বাংলাদেশের আজকের অর্থনীতি ও রপ্তানি খবর',
          'ঢাকার আবহাওয়া ও মেট্রোরেল সর্বশেষ আপডেট',
          'বাংলাদেশ ক্রিকেট দলের সর্বশেষ খবর',
          'বাংলাদেশ প্রযুক্তি ও স্টার্টআপ সংবাদ',
        ];

  const runLiveSearch = async (targetQuery: string) => {
    const q = targetQuery.trim();
    if (!q) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/ai/live-search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: q }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || t('লাইভ অনুসন্ধান ব্যর্থ হয়েছে', 'Live search failed'));
      }
      setResult(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('সার্ভারে সংযোগ করা যায়নি', 'Unable to connect to server'));
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void runLiveSearch(query);
  };

  return (
    <section
      aria-label={t('লাইভ গুগল সার্চ সংবাদ ব্রিফিং', 'Live Web Search News Briefing')}
      className="bg-slate-50 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 rounded-lg p-5 md:p-6"
    >
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 mb-4">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold text-[#C8102E] dark:text-rose-400 mb-1">
            <Globe className="w-4 h-4" aria-hidden="true" />
            <span>
              {t(
                'লাইভ ওয়েব সার্চ গ্রাউন্ডিং · রিয়েল-টাইম তথ্য যাচাই',
                'Live Web Search Grounding · Real-Time Fact Verification'
              )}
            </span>
          </div>
          <h2 className="text-lg md:text-xl font-bold text-slate-900 dark:text-white">
            {t(
              'যেকোনো চলমান বাংলাদেশ বা বিশ্ব সংবাদ বিষয়ে তাৎক্ষণিক সারসংক্ষেপ খুঁজুন',
              'Get an instant briefing on any developing Bangladesh or global news topic'
            )}
          </h2>
        </div>

        <form onSubmit={handleSubmit} className="flex items-center gap-2 w-full lg:w-[440px]">
          <label htmlFor="live-grounding-input" className="sr-only">
            {t('লাইভ সংবাদ অনুসন্ধান', 'Live news search')}
          </label>
          <input
            id="live-grounding-input"
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t('যেমন: বাংলাদেশের রিজার্ভ বা আজকের খেলা...', 'e.g. Bangladesh reserves or today cricket...')}
            className="flex-1 min-w-0 px-3.5 py-2.5 text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-[#0B192C] dark:focus:ring-rose-500"
          />
          <button
            type="submit"
            disabled={loading || query.trim().length < 2}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 text-sm font-semibold text-white bg-[#0B192C] hover:bg-[#C8102E] disabled:opacity-50 rounded-md transition-colors whitespace-nowrap shrink-0"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
            <span>{t('তথ্য খুঁজুন', 'Search')}</span>
          </button>
        </form>
      </div>

      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className="text-slate-500 dark:text-slate-400 font-medium">{t('দ্রুত বিষয়:', 'Quick Topics:')}</span>
        {presetTopics.map((topic) => (
          <button
            key={topic}
            type="button"
            disabled={loading}
            onClick={() => {
              setQuery(topic);
              void runLiveSearch(topic);
            }}
            className="px-3 py-1.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:border-[#0B192C] dark:hover:border-slate-500 rounded-md text-slate-700 dark:text-slate-200 transition-colors"
          >
            {topic}
          </button>
        ))}
      </div>

      {error && (
        <div
          role="alert"
          className="mt-4 p-3.5 text-sm text-rose-800 dark:text-rose-200 bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 rounded-md"
        >
          {error}
        </div>
      )}

      {result && (
        <div className="mt-5 pt-5 border-t border-slate-200 dark:border-slate-800">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400 mb-3 tabular-nums">
            <span className="font-semibold text-slate-800 dark:text-slate-200">
              {t('এআই-সংকলিত লাইভ সার্চ ব্রিফিং (AI Briefing):', 'AI-Compiled Live Briefing:')} {result.query}
            </span>
            <span>
              {t('হালনাগাদ:', 'Updated:')} {formatTime(result.generatedAt, 'short')}
            </span>
          </div>

          <div className="text-sm md:text-base text-slate-800 dark:text-slate-200 leading-relaxed whitespace-pre-line mb-4">
            {result.briefingBn}
          </div>

          {result.sources.length > 0 && (
            <div>
              <h3 className="text-xs font-bold text-slate-700 dark:text-slate-300 mb-2">
                {t(`যাচাইকৃত ওয়েব উৎস (${num(result.sources.length)}টি):`, `Verified Web Sources (${num(result.sources.length)}):`)}
              </h3>
              <div className="flex flex-wrap gap-2">
                {result.sources.map((src, idx) => (
                  <a
                    key={`${src.url}-${idx}`}
                    href={src.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => trackLinkClick({ targetUrl: src.url })}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-md text-[#0B192C] dark:text-slate-200 hover:border-[#C8102E] transition-colors"
                  >
                    <span className="truncate max-w-[240px]">{src.title}</span>
                    <ExternalLink className="w-3 h-3 shrink-0" aria-hidden="true" />
                  </a>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
};
