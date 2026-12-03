import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  ExternalLink,
  Layers,
  RefreshCw,
  Search,
  Sparkles,
  Zap,
} from 'lucide-react';
import { useLanguage } from '../../contexts/LanguageContext';
import type { AiPipelineStats, CategoryDistributionItem } from '../../shared/adminMetrics';
import { NEWS_CATEGORIES } from '../../shared/bangladeshData';

interface AdminAiNewsroomTabProps {
  token: string;
  onPublicDataChanged: () => void;
  notify: (msg: string) => void;
}

interface AiOverviewData {
  geminiConfigured: boolean;
  stats: AiPipelineStats;
  categoryBreakdown: CategoryDistributionItem[];
  unSummarizedQueue: Array<{
    id: string;
    title: string;
    publisher_name: string;
    category_id: string;
    language: string;
    status: string;
    published_at: string;
    ai_summary: string | null;
  }>;
  multiSourceClusters: Array<{
    id: string;
    topic_title_bn: string;
    category_id: string;
    conflict_summary: string | null;
    updated_at: string;
    article_count: number;
  }>;
}

export const AdminAiNewsroomTab: React.FC<AdminAiNewsroomTabProps> = ({
  token,
  onPublicDataChanged,
  notify,
}) => {
  const { lang, t, num, formatTime } = useLanguage();
  const [data, setData] = useState<AiOverviewData | null>(null);
  const [loading, setLoading] = useState(true);
  const [batchBusy, setBatchBusy] = useState(false);
  const [batchLimit, setBatchLimit] = useState(3);
  const [batchCategory, setBatchCategory] = useState('');
  const [itemBusyId, setItemBusyId] = useState<string | null>(null);

  // Live Google Search verification console
  const [searchQuery, setSearchQuery] = useState('');
  const [searchBusy, setSearchBusy] = useState(false);
  const [searchResult, setSearchResult] = useState<{
    query: string;
    briefingBn: string;
    sources: Array<{ title: string; url: string }>;
    generatedAt: string;
  } | null>(null);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/admin/ai/overview', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        setData(await res.json());
      }
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  const handleBatchEnrich = async () => {
    setBatchBusy(true);
    try {
      const res = await fetch('/api/admin/ai/batch-enrich', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ limit: batchLimit, categoryId: batchCategory }),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error || t('এআই প্রক্রিয়াকরণ ব্যর্থ হয়েছে', 'AI batch enrichment failed'));
      }
      notify(
        t(
          `${num(json.enrichedCount || 0)}টি সংবাদের এআই সারসংক্ষেপ ও তথ্য আপডেট হয়েছে`,
          `Enriched ${json.enrichedCount || 0} stories with AI summaries and key facts`
        )
      );
      onPublicDataChanged();
      await loadOverview();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'AI enrichment error');
    } finally {
      setBatchBusy(false);
    }
  };

  const handleAnalyzeSingle = async (id: string) => {
    setItemBusyId(id);
    try {
      const res = await fetch(`/api/admin/ai/analyze/${id}`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'AI analysis failed');
      notify(t('সংবাদের এআই বিশ্লেষণ সম্পন্ন হয়েছে', 'AI summary & key facts saved'));
      onPublicDataChanged();
      await loadOverview();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'AI error');
    } finally {
      setItemBusyId(null);
    }
  };

  const handleClusterCompare = async (clusterId: string) => {
    setItemBusyId(clusterId);
    try {
      const res = await fetch(`/api/admin/ai/compare-cluster/${clusterId}`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Comparison failed');
      notify(t('মাল্টি-সোর্স তুলনামূলক বিশ্লেষণ সম্পন্ন হয়েছে', 'Multi-source conflict comparison updated'));
      onPublicDataChanged();
      await loadOverview();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Compare error');
    } finally {
      setItemBusyId(null);
    }
  };

  const handleLiveVerifySearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (searchQuery.trim().length < 2) return;
    setSearchBusy(true);
    try {
      const res = await fetch('/api/ai/live-search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: searchQuery.trim() }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Live search failed');
      setSearchResult(json);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Live verification search failed');
    } finally {
      setSearchBusy(false);
    }
  };

  if (loading && !data) {
    return (
      <div className="p-6 text-xs text-slate-500">
        {t('এআই নিউজরুম পাইপলাইন লোড হচ্ছে...', 'Loading AI Newsroom pipeline metrics...')}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* AI Pipeline Summary & Batch Enrichment Bar */}
      <div className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#C8102E]" aria-hidden="true" />
              <span>{t('এআই নিউজরুম ও অটো-কিউরেশন স্টুডিও', 'AI Newsroom & Auto-Curation Hub')}</span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {t(
                'প্রকৃত সংগৃহীত সংবাদের এআই সারসংক্ষেপ, মাল্টি-সোর্স তথ্য যাচাই ও লাইভ অনুসন্ধান নিয়ন্ত্রণ।',
                'Live AI summary enrichment, multi-source conflict comparison, and grounded fact verification.'
              )}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <span
              className={`px-2.5 py-1 rounded text-xs font-semibold inline-flex items-center gap-1 ${
                data?.geminiConfigured
                  ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                  : 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
              }`}
            >
              <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>
                {data?.geminiConfigured
                  ? t('Gemini AI সচল', 'Gemini AI Ready')
                  : t('GEMINI_API_KEY সেট নেই', 'GEMINI_API_KEY Missing')}
              </span>
            </span>
            <button
              type="button"
              onClick={() => void loadOverview()}
              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold border border-slate-300 dark:border-slate-700 rounded-md hover:border-[#C8102E]"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>{t('রিফ্রেশ', 'Refresh')}</span>
            </button>
          </div>
        </div>

        {data && (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="p-3.5 rounded-md bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
              <div className="text-[11px] text-slate-500">{t('মোট সক্রিয় সংবাদ', 'Total Eligible Stories')}</div>
              <div className="text-xl font-bold font-mono-tabular mt-1">{num(data.stats.totalArticles)}</div>
            </div>
            <div className="p-3.5 rounded-md bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
              <div className="text-[11px] text-slate-500">{t('এআই সারসংক্ষেপ কভারেজ', 'AI Brief Coverage')}</div>
              <div className="text-xl font-bold font-mono-tabular mt-1">
                {num(data.stats.aiCoveragePct)}% ({num(data.stats.aiSummarizedCount)})
              </div>
            </div>
            <div className="p-3.5 rounded-md bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
              <div className="text-[11px] text-slate-500">{t('অপেক্ষমাণ (AI বাকি)', 'Pending AI Briefs')}</div>
              <div className="text-xl font-bold font-mono-tabular mt-1 text-amber-600">
                {num(data.stats.unSummarizedCount)}
              </div>
            </div>
            <div className="p-3.5 rounded-md bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
              <div className="text-[11px] text-slate-500">{t('মাল্টি-সোর্স ক্লাস্টার', 'Multi-Source Clusters')}</div>
              <div className="text-xl font-bold font-mono-tabular mt-1 text-indigo-600 dark:text-indigo-400">
                {num(data.stats.multiSourceClustersCount)}
              </div>
            </div>
          </div>
        )}

        {/* Batch AI Enrichment Controls */}
        <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="font-semibold text-slate-600 dark:text-slate-300">
              {t('ব্যাচ এনরিচমেন্ট ফিল্টার:', 'Batch Target:')}
            </span>
            <select
              aria-label={t('ক্যাটাগরি ফিল্টার', 'Category Filter')}
              value={batchCategory}
              onChange={(e) => setBatchCategory(e.target.value)}
              className="px-2.5 py-1.5 bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded"
            >
              <option value="">{t('সকল বিভাগ', 'All Categories')}</option>
              {NEWS_CATEGORIES.filter((c) => c.id !== 'latest' && c.id !== 'top').map((c) => (
                <option key={c.id} value={c.id}>
                  {lang === 'en' ? c.nameEn : c.nameBn}
                </option>
              ))}
            </select>
            <select
              aria-label={t('ব্যাচ সংখ্যা', 'Batch Limit')}
              value={batchLimit}
              onChange={(e) => setBatchLimit(Number(e.target.value))}
              className="px-2.5 py-1.5 bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded"
            >
              <option value={1}>{t('১টি সংবাদ', '1 Story')}</option>
              <option value={3}>{t('৩টি সংবাদ', '3 Stories')}</option>
              <option value={5}>{t('৫টি সংবাদ', '5 Stories')}</option>
            </select>
          </div>
          <button
            type="button"
            disabled={batchBusy || !data?.geminiConfigured}
            onClick={() => void handleBatchEnrich()}
            className="inline-flex items-center gap-1.5 px-4 py-2 font-semibold text-white bg-[#C8102E] hover:bg-[#0B192C] rounded-md disabled:opacity-50 whitespace-nowrap shrink-0 transition-colors"
          >
            <Zap className="w-3.5 h-3.5" />
            <span>
              {batchBusy
                ? t('এআই প্রসেস চলছে...', 'Enriching Batch...')
                : t('এআই দিয়ে ব্যাচ এনরিচ করুন', 'Run Batch AI Enrichment')}
            </span>
          </button>
        </div>
      </div>

      {/* Live Google Search Fact Verification */}
      <div className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg space-y-4">
        <div>
          <h3 className="text-sm font-bold flex items-center gap-2">
            <Search className="w-4 h-4 text-[#C8102E]" aria-hidden="true" />
            <span>{t('লাইভ গুগল সার্চ গ্রাউন্ডিং ও ফ্যাক্ট-চেক', 'Live Google Search Grounded Fact-Check')}</span>
          </h3>
          <p className="text-xs text-slate-500">
            {t(
              'চলমান কোনো সংবাদ বা দাবি সরাসরি রিয়েল-টাইম ওয়েব সোর্স থেকে যাচাই করুন।',
              'Verify breaking claims or events against live grounded Google Search sources.'
            )}
          </p>
        </div>

        <form onSubmit={handleLiveVerifySearch} className="flex flex-col sm:flex-row gap-2 text-xs">
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={t('যাচাই করার বিষয় লিখুন (যেমন: বাংলাদেশ ব্যাংক রিজার্ভ বা পদ্মা সেতু)', 'Enter topic to verify (e.g. Dhaka Metro Rail schedule or economy update)')}
            className="flex-1 px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md"
          />
          <button
            type="submit"
            disabled={searchBusy || searchQuery.trim().length < 2}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 font-semibold text-white bg-[#0B192C] hover:bg-[#C8102E] rounded-md disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <Search className="w-3.5 h-3.5" />
            <span>{searchBusy ? t('অনুসন্ধান চলছে...', 'Verifying...') : t('লাইভ যাচাই করুন', 'Verify Now')}</span>
          </button>
        </form>

        {searchResult && (
          <div className="p-4 rounded-md bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-3 text-xs">
            <div className="flex items-center justify-between text-[11px] text-slate-500">
              <span className="font-semibold text-slate-700 dark:text-slate-300">{searchResult.query}</span>
              <span className="font-mono-tabular">{formatTime(searchResult.generatedAt, 'full')}</span>
            </div>
            <div className="whitespace-pre-line text-slate-800 dark:text-slate-200 leading-relaxed">
              {searchResult.briefingBn}
            </div>
            {searchResult.sources.length > 0 && (
              <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex flex-wrap gap-2">
                {searchResult.sources.slice(0, 6).map((src, idx) => (
                  <a
                    key={`${src.url}-${idx}`}
                    href={src.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[#C8102E] hover:underline"
                  >
                    <span className="truncate max-w-[180px]">{src.title}</span>
                    <ExternalLink className="w-3 h-3 shrink-0" />
                  </a>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Multi-Source Clusters + Unsummarized Queue */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg space-y-3">
          <h3 className="text-sm font-bold flex items-center gap-2">
            <Layers className="w-4 h-4 text-[#C8102E]" aria-hidden="true" />
            <span>{t('মাল্টি-সোর্স সংবাদ ক্লাস্টার ও তথ্য তুলনা', 'Multi-Source Clusters & Conflict Check')}</span>
          </h3>
          {!data || data.multiSourceClusters.length === 0 ? (
            <p className="text-xs text-slate-500 py-6 text-center">
              {t('এখনো একাধিক উৎসের অভিন্ন সংবাদ ক্লাস্টার তৈরি হয়নি।', 'No multi-source clusters detected yet.')}
            </p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-96 overflow-y-auto text-xs">
              {data.multiSourceClusters.map((cl) => (
                <div key={cl.id} className="py-3 flex items-start justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <div className="font-semibold text-slate-900 dark:text-slate-100">{cl.topic_title_bn}</div>
                    <div className="text-[11px] text-slate-500">
                      {num(cl.article_count)} {t('টি সংবাদমাধ্যম', 'sources')} · {cl.category_id}
                    </div>
                    {cl.conflict_summary && (
                      <div className="text-[11px] text-slate-600 dark:text-slate-400 line-clamp-2">
                        {cl.conflict_summary}
                      </div>
                    )}
                  </div>
                  <button
                    type="button"
                    disabled={itemBusyId === cl.id}
                    onClick={() => void handleClusterCompare(cl.id)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 font-semibold bg-[#0B192C] hover:bg-[#C8102E] text-white rounded whitespace-nowrap shrink-0"
                  >
                    <Sparkles className="w-3 h-3" />
                    <span>{itemBusyId === cl.id ? '...' : t('তুলনা করুন', 'AI Compare')}</span>
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg space-y-3">
          <h3 className="text-sm font-bold flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[#C8102E]" aria-hidden="true" />
            <span>{t('এআই সারসংক্ষেপ অপেক্ষমাণ তালিকা', 'Stories Waiting for AI Brief')}</span>
          </h3>
          {!data || data.unSummarizedQueue.length === 0 ? (
            <p className="text-xs text-emerald-600 py-6 text-center font-semibold">
              {t('সকল সক্রিয় সংবাদের এআই সারসংক্ষেপ সম্পন্ন হয়েছে!', 'All eligible stories have AI briefs!')}
            </p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-96 overflow-y-auto text-xs">
              {data.unSummarizedQueue.map((art) => (
                <div key={art.id} className="py-2.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="font-semibold text-slate-900 dark:text-slate-100 truncate">{art.title}</div>
                    <div className="text-[11px] text-slate-500 flex items-center gap-2 mt-0.5">
                      <span>{art.publisher_name}</span>
                      <span>·</span>
                      <span className="font-mono">{art.category_id}</span>
                      <span>·</span>
                      <span className="font-mono-tabular">{formatTime(art.published_at, 'short')}</span>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={itemBusyId === art.id}
                    onClick={() => void handleAnalyzeSingle(art.id)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 font-semibold bg-[#0B192C] hover:bg-[#C8102E] text-white rounded whitespace-nowrap shrink-0"
                  >
                    <Sparkles className="w-3 h-3" />
                    <span>{itemBusyId === art.id ? '...' : t('বিশ্লেষণ', 'AI Analyse')}</span>
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
