import React from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowUpRight,
  BarChart3,
  CheckCircle2,
  Clock,
  Eye,
  Inbox,
  Layers,
  Link2,
  Megaphone,
  Newspaper,
  Radio,
  RefreshCw,
  Rss,
  ShieldAlert,
  Sparkles,
  Timer,
} from 'lucide-react';
import { useLanguage } from '../../contexts/LanguageContext';
import type { AdminActionCounts, AiPipelineStats, CategoryDistributionItem } from '../../shared/adminMetrics';
import type { Publisher } from '../../types/news';

export interface AdminOverviewPayload {
  metrics: Record<string, number>;
  actionCounts?: AdminActionCounts;
  aiStats?: AiPipelineStats;
  categoryBreakdown?: CategoryDistributionItem[];
  recentArticles?: Array<{
    id: string;
    title: string;
    publisher_name: string;
    category_id: string;
    status: string;
    is_breaking: number;
    image_url: string | null;
    ai_labelled: number;
    published_at: string;
    created_at: string;
  }>;
  rssWorker?: {
    isBulkCollecting: boolean;
    startedAt: string | null;
    lastHeartbeatAt: string | null;
    lastBulkSyncAt: string | null;
  };
  trendingStories: Array<{
    id: string;
    title: string;
    publisher_name: string;
    category_id: string;
    view_count: number;
    share_count: number;
  }>;
  dailyTraffic: Array<{ day: string; pageviews: number; visitors: number }>;
}

interface AdminOverviewPanelProps {
  overview: AdminOverviewPayload;
  publishers: Publisher[];
  readerActivity: {
    summary: {
      activeVisitors15m: number;
      uniqueSessions: number;
      totalNewsViews: number;
      totalLinkClicks: number;
      totalDurationSeconds: number;
      avgDurationSeconds: number;
    };
    recentEvents: Array<{
      id: number;
      event_type: string;
      page_path: string;
      target_url: string | null;
      duration_seconds: number;
      device_type: string;
      created_at: string;
      article_title: string | null;
    }>;
  } | null;
  lastCollectedAt: string | null;
  lastSyncAt: string | null;
  dhakaClockLabel: string;
  avgDurationLabel: string;
  bulkSyncBusy: boolean;
  onBulkSync: () => void;
  onNavigateTab: (
    tab: 'publishers' | 'activity' | 'news' | 'contacts' | 'ads' | 'settings' | 'ai_studio' | 'categories'
  ) => void;
}

export const AdminOverviewPanel: React.FC<AdminOverviewPanelProps> = ({
  overview,
  publishers,
  readerActivity,
  lastCollectedAt,
  lastSyncAt,
  dhakaClockLabel,
  avgDurationLabel,
  bulkSyncBusy,
  onBulkSync,
  onNavigateTab,
}) => {
  const { lang, t, num, formatTime } = useLanguage();
  const actions = overview.actionCounts || {
    pendingReviews: overview.metrics.pendingReviews || 0,
    unreadContacts: 0,
    pendingAdInquiries: 0,
    pendingCorrections: 0,
    degradedFeeds: overview.metrics.failedPublishers || 0,
    totalPending: (overview.metrics.pendingReviews || 0) + (overview.metrics.failedPublishers || 0),
  };

  const categoryRows = overview.categoryBreakdown || [];
  const recentArticles = overview.recentArticles || [];
  const aiStats = overview.aiStats;
  const workerActive = Boolean(overview.rssWorker?.isBulkCollecting || bulkSyncBusy);

  const actionItems = [
    {
      key: 'pendingReviews',
      count: actions.pendingReviews,
      label: t('অনুমোদনের অপেক্ষায় সংবাদ', 'Pending News Reviews'),
      tab: 'news' as const,
      icon: <Newspaper className="w-4 h-4 text-amber-600" />,
    },
    {
      key: 'unreadContacts',
      count: actions.unreadContacts,
      label: t('অপঠিত যোগাযোগ বার্তা', 'Unread Contact Messages'),
      tab: 'contacts' as const,
      icon: <Inbox className="w-4 h-4 text-sky-600" />,
    },
    {
      key: 'pendingAdInquiries',
      count: actions.pendingAdInquiries,
      label: t('নতুন বিজ্ঞাপন আবেদন', 'Pending Ad Requests'),
      tab: 'ads' as const,
      icon: <Megaphone className="w-4 h-4 text-[#C8102E]" />,
    },
    {
      key: 'pendingCorrections',
      count: actions.pendingCorrections,
      label: t('সংশোধন ও টেকডাউন অনুরোধ', 'Correction Requests'),
      tab: 'settings' as const,
      icon: <ShieldAlert className="w-4 h-4 text-indigo-600" />,
    },
    {
      key: 'degradedFeeds',
      count: actions.degradedFeeds,
      label: t('ত্রুটিপূর্ণ / ধীর ফিড', 'Degraded Feeds'),
      tab: 'publishers' as const,
      icon: <AlertTriangle className="w-4 h-4 text-rose-600" />,
    },
  ];

  const primaryKpis = [
    {
      label: t('আজকের প্রকৃত ভিজিটর', 'Visitors Today (Real)'),
      val: num(overview.metrics.totalVisitorsToday || 0),
      sub: t(`১৫ মিনিটে সক্রিয়: ${num(overview.metrics.activeRealtimeVisitors || 0)}`, `Active 15m: ${overview.metrics.activeRealtimeVisitors || 0}`),
      icon: <Activity className="w-4 h-4 text-[#C8102E]" />,
    },
    {
      label: t('মোট পেজ ভিউ', 'Total Page Views'),
      val: num(overview.metrics.totalPageViews || 0),
      sub: t(`গড় সময়: ${avgDurationLabel}`, `Avg Time: ${avgDurationLabel}`),
      icon: <Eye className="w-4 h-4 text-sky-600" />,
    },
    {
      label: t('প্রকাশিত লাইভ সংবাদ', 'Published Live Stories'),
      val: num(overview.metrics.publishedNewsCount || 0),
      sub: t(`আজ সংগৃহীত: ${num(overview.metrics.collectedTodayCount || 0)}`, `Collected Today: ${overview.metrics.collectedTodayCount || 0}`),
      icon: <Newspaper className="w-4 h-4 text-emerald-600" />,
    },
    {
      label: t('সচল সংবাদমাধ্যম', 'Active Publishers'),
      val: num(overview.metrics.connectedPublishers || 0),
      sub: t(`ব্রেকিং সচল: ${num(overview.metrics.breakingCount || 0)}`, `Breaking: ${overview.metrics.breakingCount || 0}`),
      icon: <Rss className="w-4 h-4 text-amber-600" />,
    },
    {
      label: t('এআই সারসংক্ষেপ কভারেজ', 'AI Brief Coverage'),
      val: `${num(aiStats ? aiStats.aiCoveragePct : 0)}%`,
      sub: t(
        `${num(aiStats?.aiSummarizedCount || 0)} / ${num(aiStats?.totalArticles || 0)} সংবাদ`,
        `${aiStats?.aiSummarizedCount || 0} / ${aiStats?.totalArticles || 0} stories`
      ),
      icon: <Sparkles className="w-4 h-4 text-indigo-600" />,
    },
    {
      label: t('মূল ছবির প্রাপ্যতা', 'Original Image Coverage'),
      val: `${num(aiStats ? aiStats.originalImagePct : 0)}%`,
      sub: t(
        `${num(aiStats?.multiSourceClustersCount || 0)}টি মাল্টি-সোর্স ক্লাস্টার`,
        `${aiStats?.multiSourceClustersCount || 0} multi-source clusters`
      ),
      icon: <Layers className="w-4 h-4 text-teal-600" />,
    },
    {
      label: t('আউটবাউন্ড লিংক ক্লিক', 'Outbound Link Clicks'),
      val: num(readerActivity?.summary.totalLinkClicks ?? 0),
      sub: t(
        `মোট সেশন: ${num(readerActivity?.summary.uniqueSessions ?? 0)}`,
        `Sessions: ${readerActivity?.summary.uniqueSessions ?? 0}`
      ),
      icon: <Link2 className="w-4 h-4 text-slate-600 dark:text-slate-300" />,
    },
    {
      label: t('স্পনসরশিপ আয় (BDT)', 'Sponsorship Revenue (BDT)'),
      val: `${num(overview.metrics.estimatedRevenueBdt || 0)} ৳`,
      sub: t(
        `ইমপ্রেশন: ${num(overview.metrics.adImpressions || 0)} · ক্লিক: ${num(overview.metrics.adClicks || 0)}`,
        `Impr: ${overview.metrics.adImpressions || 0} · Clicks: ${overview.metrics.adClicks || 0}`
      ),
      icon: <Megaphone className="w-4 h-4 text-rose-600" />,
    },
  ];

  return (
    <div className="space-y-6">
      {/* Live Operations & Time Strip */}
      <div className="p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-5">
          <div className="flex items-center gap-2.5">
            <Radio
              className={`w-4 h-4 ${workerActive ? 'text-[#C8102E] animate-spin' : 'text-emerald-600'}`}
              aria-hidden="true"
            />
            <div>
              <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                {t('ঢাকা লাইভ সময় (BST)', 'Dhaka Live Time (BST)')}
              </div>
              <div className="text-sm font-bold text-slate-900 dark:text-white font-mono-tabular">
                {dhakaClockLabel}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <Clock className="w-4 h-4 text-[#C8102E]" aria-hidden="true" />
            <div>
              <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                {t('সর্বশেষ নিউজ সংগ্রহ', 'Last News Collected')}
              </div>
              <div className="text-sm font-bold text-slate-900 dark:text-white font-mono-tabular">
                {lastCollectedAt ? formatTime(lastCollectedAt, 'full') : t('তথ্য নেই', 'Pending')}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <RefreshCw className="w-4 h-4 text-emerald-600" aria-hidden="true" />
            <div>
              <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                {t('সর্বশেষ ফিড সিঙ্ক', 'Last Feed Sync')}
              </div>
              <div className="text-sm font-bold text-slate-900 dark:text-white font-mono-tabular">
                {lastSyncAt ? formatTime(lastSyncAt, 'full') : t('অপেক্ষমাণ', 'Pending')}
              </div>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={workerActive}
            onClick={onBulkSync}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#C8102E] hover:bg-[#0B192C] rounded-md whitespace-nowrap shrink-0 disabled:opacity-60 transition-colors"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${workerActive ? 'animate-spin' : ''}`} />
            <span>{workerActive ? t('সিঙ্ক চলছে...', 'Syncing Feeds...') : t('সব লাইভ ফিড সিঙ্ক করুন', 'Sync All Live Feeds')}</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigateTab('ai_studio')}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold border border-slate-300 dark:border-slate-700 rounded-md hover:border-[#C8102E] whitespace-nowrap shrink-0"
          >
            <Sparkles className="w-3.5 h-3.5 text-[#C8102E]" />
            <span>{t('এআই নিউজরুম', 'AI Newsroom')}</span>
          </button>
        </div>
      </div>

      {/* Action Center */}
      <section aria-label={t('করণীয় কেন্দ্র', 'Action Center')} className="p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            {actions.totalPending === 0 ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600" aria-hidden="true" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-amber-600" aria-hidden="true" />
            )}
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              {t('অপারেশন অ্যাকশন সেন্টার', 'Live Action Center')}
            </h2>
          </div>
          <span className="text-xs font-mono-tabular text-slate-500 dark:text-slate-400">
            {actions.totalPending === 0
              ? t('সবকিছু স্বাভাবিক ও হালনাগাদ আছে', 'All queues clear & operational')
              : t(`মোট ${num(actions.totalPending)}টি বিষয়ে মনোযোগ প্রয়োজন`, `${actions.totalPending} pending items need attention`)}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          {actionItems.map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => onNavigateTab(item.tab)}
              className="p-3 rounded-md border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 hover:border-[#C8102E] text-left transition-colors flex items-center justify-between gap-2"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-600 dark:text-slate-400 leading-snug">
                  <span className="shrink-0">{item.icon}</span>
                  <span>{item.label}</span>
                </div>
                <div
                  className={`text-lg font-bold font-mono-tabular mt-1 ${
                    item.count > 0 ? 'text-slate-900 dark:text-white' : 'text-slate-400'
                  }`}
                >
                  {num(item.count)}
                </div>
              </div>
              <ArrowUpRight className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
            </button>
          ))}
        </div>
      </section>

      {/* Primary 8 KPI Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {primaryKpis.map((kpi) => (
          <div
            key={kpi.label}
            className="p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg flex flex-col justify-between gap-2"
          >
            <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
              <span className="font-medium truncate">{kpi.label}</span>
              {kpi.icon}
            </div>
            <div className="text-2xl font-bold font-mono-tabular text-slate-900 dark:text-white">
              {kpi.val}
            </div>
            <div className="text-[11px] font-mono-tabular text-slate-500 dark:text-slate-400 truncate">
              {kpi.sub}
            </div>
          </div>
        ))}
      </div>

      {/* Charts Row: Traffic Trend + Category News Distribution */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-[#C8102E]" aria-hidden="true" />
              <span>{t('দৈনিক প্রকৃত পাঠক ট্রাফিক প্রবণতা', 'Real Recorded Traffic Trend')}</span>
            </h2>
            <button
              type="button"
              onClick={() => onNavigateTab('activity')}
              className="text-xs font-semibold text-[#C8102E] hover:underline whitespace-nowrap"
            >
              {t('বিস্তারিত →', 'Details →')}
            </button>
          </div>
          {overview.dailyTraffic.length === 0 ? (
            <p className="text-xs text-slate-500 py-8 text-center">
              {t(
                'এই সময়সীমায় কোনো ভিজিটর ইভেন্ট রেকর্ড হয়নি। পাবলিক পেজ ভিজিট করলে রিয়েল-টাইম তথ্য দেখা যাবে।',
                'No analytics events recorded yet in this range. Visit public pages to record real traffic.'
              )}
            </p>
          ) : (
            <div className="space-y-3">
              {overview.dailyTraffic.map((d) => {
                const maxPv = Math.max(1, ...overview.dailyTraffic.map((x) => x.pageviews));
                return (
                  <div key={d.day} className="space-y-1">
                    <div className="flex justify-between text-xs font-mono-tabular">
                      <span className="font-semibold text-slate-700 dark:text-slate-300">{d.day}</span>
                      <span className="text-slate-600 dark:text-slate-400">
                        {num(d.pageviews)} {t('ভিউ', 'views')} · {num(d.visitors)} {t('সেশন', 'sessions')}
                      </span>
                    </div>
                    <div className="h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-[#C8102E] rounded-full transition-all"
                        style={{ width: `${Math.max(5, Math.round((d.pageviews / maxPv) * 100))}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold flex items-center gap-2">
              <Layers className="w-4 h-4 text-[#C8102E]" aria-hidden="true" />
              <span>{t('বিভাগভিত্তিক প্রকাশিত সংবাদ বিভাজন', 'Live Published Category Distribution')}</span>
            </h2>
            <button
              type="button"
              onClick={() => onNavigateTab('categories')}
              className="text-xs font-semibold text-[#C8102E] hover:underline whitespace-nowrap"
            >
              {t('বিভাগসমূহ →', 'Categories →')}
            </button>
          </div>
          {categoryRows.length === 0 ? (
            <p className="text-xs text-slate-500 py-8 text-center">
              {t('কোনো প্রকাশিত সংবাদ নেই।', 'No published articles yet.')}
            </p>
          ) : (
            <div className="space-y-2.5">
              {categoryRows.slice(0, 8).map((cat) => (
                <div key={cat.categoryId} className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="font-semibold text-slate-700 dark:text-slate-200">
                      {lang === 'en' ? cat.nameEn : cat.nameBn}
                    </span>
                    <span className="font-mono-tabular text-slate-500">
                      {num(cat.count)} ({num(cat.sharePct)}%)
                    </span>
                  </div>
                  <div className="h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-[#0B192C] dark:bg-sky-500 rounded-full"
                      style={{ width: `${cat.barPct}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Live Stories Feed + Top Performing Stories */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold">
              {t('সর্বশেষ সংগৃহীত লাইভ সংবাদ', 'Latest Collected Live Stories')}
            </h2>
            <button
              type="button"
              onClick={() => onNavigateTab('news')}
              className="text-xs font-semibold text-[#C8102E] hover:underline whitespace-nowrap"
            >
              {t('নিউজ কিউ →', 'News Queue →')}
            </button>
          </div>
          {recentArticles.length === 0 ? (
            <p className="text-xs text-slate-500 py-6 text-center">
              {t('এখনো কোনো সংবাদ সংগৃহীত হয়নি।', 'No live articles collected yet.')}
            </p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              {recentArticles.map((art) => (
                <div key={art.id} className="py-2.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                      {art.title}
                    </div>
                    <div className="text-[11px] text-slate-500 flex flex-wrap items-center gap-2 mt-0.5">
                      <span>{art.publisher_name}</span>
                      <span>·</span>
                      <span className="font-mono">{art.category_id}</span>
                      {Boolean(art.ai_labelled) && (
                        <span className="text-indigo-600 dark:text-indigo-400 font-semibold">AI Brief</span>
                      )}
                      {art.status === 'editorial_review' && (
                        <span className="text-amber-600 font-semibold">{t('রিভিউ কিউ', 'Review')}</span>
                      )}
                    </div>
                  </div>
                  <span className="text-[11px] font-mono-tabular text-slate-400 shrink-0">
                    {formatTime(art.created_at, 'short')}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg space-y-3">
          <h2 className="text-sm font-bold">
            {t('সর্বাধিক পঠিত সংবাদ (প্রকৃত ভিউ)', 'Top Performing Stories (Real Views)')}
          </h2>
          {overview.trendingStories.length === 0 ? (
            <p className="text-xs text-slate-500 py-6 text-center">
              {t('কোনো পাঠ তথ্য পাওয়া যায়নি।', 'No story view metrics yet.')}
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                    <th className="py-2 pr-3">{t('শিরোনাম', 'Headline')}</th>
                    <th className="py-2 px-2">{t('উৎস', 'Source')}</th>
                    <th className="py-2 pl-2 text-right">{t('ভিউ', 'Views')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {overview.trendingStories.map((st) => (
                    <tr key={st.id}>
                      <td className="py-2 pr-3 font-medium truncate max-w-[240px]">{st.title}</td>
                      <td className="py-2 px-2 text-slate-500 whitespace-nowrap">{st.publisher_name}</td>
                      <td className="py-2 pl-2 text-right font-mono-tabular">{num(st.view_count)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Connected Platforms + Live Reader Stream */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold">
              {t('সংযুক্ত প্ল্যাটফর্ম ও সর্বশেষ নিউজ সংগ্রহ', 'Connected Platforms & Last Collection Time')}
            </h2>
            <button
              type="button"
              onClick={() => onNavigateTab('publishers')}
              className="text-xs font-semibold text-[#C8102E] hover:underline whitespace-nowrap"
            >
              {t('বিস্তারিত →', 'Full Schedule →')}
            </button>
          </div>
          <div className="overflow-x-auto max-h-80">
            <table className="w-full text-xs text-left">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                  <th className="py-2 pr-2">{t('প্ল্যাটফর্ম', 'Platform')}</th>
                  <th className="py-2 px-2">{t('অবস্থা', 'Health')}</th>
                  <th className="py-2 pl-2 text-right">{t('সর্বশেষ নিউজ সংগ্রহ', 'Last News Collected')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {publishers.slice(0, 10).map((p) => (
                  <tr key={p.id}>
                    <td className="py-2 pr-2 font-semibold">{lang === 'en' ? p.name : p.name_bn}</td>
                    <td className="py-2 px-2">
                      <span
                        className={`text-[11px] font-semibold ${
                          p.connection_health === 'healthy'
                            ? 'text-emerald-600'
                            : p.connection_health === 'requires_reauth'
                              ? 'text-rose-600'
                              : 'text-amber-600'
                        }`}
                      >
                        {p.connection_health}
                      </span>
                    </td>
                    <td className="py-2 pl-2 text-right font-mono-tabular whitespace-nowrap">
                      {p.latest_article_at
                        ? formatTime(p.latest_article_at, 'short')
                        : p.last_success_at
                          ? formatTime(p.last_success_at, 'short')
                          : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold flex items-center gap-2">
              <Timer className="w-4 h-4 text-[#C8102E]" aria-hidden="true" />
              <span>{t('লাইভ পাঠক কার্যকলাপ ও লিংক ট্র্যাকিং', 'Live Reader Views, Links & Time Spent')}</span>
            </h2>
            <button
              type="button"
              onClick={() => onNavigateTab('activity')}
              className="text-xs font-semibold text-[#C8102E] hover:underline whitespace-nowrap"
            >
              {t('সম্পূর্ণ ট্র্যাকার →', 'Open Tracker →')}
            </button>
          </div>
          {!readerActivity || readerActivity.recentEvents.length === 0 ? (
            <p className="text-xs text-slate-500 py-8 text-center">
              {t('এখনো কোনো পাঠক কার্যকলাপ রেকর্ড হয়নি।', 'No reader activity recorded in this window yet.')}
            </p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-80 overflow-y-auto text-xs">
              {readerActivity.recentEvents.slice(0, 10).map((ev) => (
                <div key={ev.id} className="py-2.5 flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="font-semibold text-slate-800 dark:text-slate-200 truncate">
                      {ev.article_title || ev.target_url || ev.page_path}
                    </div>
                    <div className="text-[11px] text-slate-500 flex flex-wrap gap-2 mt-0.5">
                      <span className="font-mono">{ev.event_type}</span>
                      <span>·</span>
                      <span>{ev.device_type}</span>
                    </div>
                  </div>
                  <span className="text-[11px] font-mono-tabular text-slate-400 shrink-0">
                    {formatTime(ev.created_at, 'short')}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
