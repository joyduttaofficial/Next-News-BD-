import React, { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  BarChart3,
  CheckCircle2,
  Clock,
  Database,
  Download,
  ExternalLink,
  Eye,
  FileSpreadsheet,
  FolderKanban,
  Globe,
  HeartPulse,
  ImagePlus,
  Inbox,
  KeyRound,
  Languages,
  Layout,
  LayoutDashboard,
  Link2,
  Lock,
  LogOut,
  Mail,
  Megaphone,
  Newspaper,
  Pencil,
  Plus,
  RefreshCw,
  Rss,
  Search,
  Settings,
  Shield,
  Sparkles,
  Star,
  Timer,
  Trash2,
  Upload,
  Users,
  XCircle,
} from 'lucide-react';
import { AdSlotBanner } from '../components/AdSlotBanner';
import {
  BackupConsolePanel,
  CategoriesPanel,
  ContactInboxPanel,
  DailyReportPanel,
  IntegrationsAndLogsPanel,
  MediaLibraryPanel,
  SecurityConsolePanel,
  SystemHealthPanel,
} from '../components/admin/AdminOperationsTabs';
import { AdminWebsiteContentTab } from '../components/admin/AdminWebsiteContentTab';
import { BangladeshMapSvg } from '../components/admin/BangladeshMapSvg';
import { SeoPanel } from '../components/admin/SeoPanel';
import { PublisherLogoSlider } from '../components/PublisherLogoSlider';
import { useLanguage } from '../contexts/LanguageContext';
import {
  AD_ANIMATION_OPTIONS,
  AD_SIZE_PRESETS,
  type AdAnimationStyle,
  type AdCreativeItem,
  type AdDeviceTarget,
} from '../shared/adHelpers';
import { NEWS_CATEGORIES, PUBLISHER_TYPES, RBAC_ROLES } from '../shared/bangladeshData';
import type { AdInquiry, AdminUser, Article, Publisher } from '../types/news';
import { navigateTo } from '../utils/clientApi';

function formatDurationLabel(totalSeconds: number, lang: 'bn' | 'en'): string {
  const sec = Math.max(0, Math.round(totalSeconds || 0));
  if (sec < 60) return lang === 'en' ? `${sec}s` : `${sec} সে.`;
  const mins = Math.floor(sec / 60);
  const remSec = sec % 60;
  if (mins < 60) return lang === 'en' ? `${mins}m ${remSec}s` : `${mins} মি. ${remSec} সে.`;
  const hrs = Math.floor(mins / 60);
  const remMin = mins % 60;
  return lang === 'en' ? `${hrs}h ${remMin}m` : `${hrs} ঘ. ${remMin} মি.`;
}

interface AdminDashboardPageProps {
  token: string;
  user: AdminUser;
  onLogout: () => void;
  onPublicDataChanged: () => void;
}

type AdminTab =
  | 'overview'
  | 'daily_report'
  | 'activity'
  | 'website_content'
  | 'publishers'
  | 'categories'
  | 'news'
  | 'analytics'
  | 'ads'
  | 'marketing'
  | 'media'
  | 'contacts'
  | 'users'
  | 'security'
  | 'health'
  | 'backups'
  | 'integrations'
  | 'seo'
  | 'settings';

interface ReaderActivityPayload {
  summary: {
    activeVisitors15m: number;
    uniqueSessions: number;
    totalNewsViews: number;
    totalLinkClicks: number;
    totalDurationSeconds: number;
    avgDurationSeconds: number;
  };
  viewedNews: Array<{
    id: string;
    title: string;
    publisher_name: string;
    category_id: string;
    view_count: number;
    recent_views: number;
    avg_duration_seconds: number;
    last_viewed_at: string;
  }>;
  clickedLinks: Array<{
    target_url: string;
    page_path: string;
    article_title: string | null;
    publisher_name: string | null;
    clicks: number;
    last_clicked_at: string;
  }>;
  recentEvents: Array<{
    id: number;
    session_hash: string;
    event_type: string;
    page_path: string;
    target_url: string | null;
    duration_seconds: number;
    device_type: string;
    referrer_source: string;
    created_at: string;
    article_title: string | null;
    publisher_name: string | null;
  }>;
  sessions: Array<{
    session_hash: string;
    device_type: string;
    referrer_source: string;
    total_events: number;
    pages_visited: number;
    total_duration_seconds: number;
    last_path: string;
    last_seen_at: string;
  }>;
}

export const AdminDashboardPage: React.FC<AdminDashboardPageProps> = ({
  token,
  user,
  onLogout,
  onPublicDataChanged,
}) => {
  const { lang, setLang, t, num, formatTime } = useLanguage();
  const [tab, setTab] = useState<AdminTab>('overview');
  const [dateDays, setDateDays] = useState(7);
  const [statusBanner, setStatusBanner] = useState<string | null>(null);

  // State per module
  const [overview, setOverview] = useState<{
    metrics: Record<string, number>;
    trendingStories: Array<{ id: string; title: string; publisher_name: string; category_id: string; view_count: number; share_count: number }>;
    dailyTraffic: Array<{ day: string; pageviews: number; visitors: number }>;
  } | null>(null);

  const [readerActivity, setReaderActivity] = useState<ReaderActivityPayload | null>(null);
  const [lastCollectedAt, setLastCollectedAt] = useState<string | null>(null);
  const [lastSyncAt, setLastSyncAt] = useState<string | null>(null);

  const [newsList, setNewsList] = useState<Article[]>([]);
  const [clusters, setClusters] = useState<Array<{ id: string; topic_title_bn: string; conflict_summary: string | null }>>([]);
  const [newsFilter, setNewsFilter] = useState<'all' | 'editorial_review' | 'published'>('all');
  const [editingArticle, setEditingArticle] = useState<Article | null>(null);
  const [aiBusyId, setAiBusyId] = useState<string | null>(null);

  const [publishers, setPublishers] = useState<Publisher[]>([]);
  const [pubLogs, setPubLogs] = useState<Array<{ id: number; publisher_name: string; status: string; message: string; created_at: string }>>([]);
  const [coverageReport, setCoverageReport] = useState<{
    summary: {
      totalPublishers: number;
      healthyCount: number;
      failedCount: number;
      reauthCount: number;
      totalArticles: number;
      withImages: number;
      brokenImages: number;
      imageAvailabilityRate: number;
    };
    errorLogs: Array<{ id: number; publisher_name: string; message: string; created_at: string }>;
  } | null>(null);
  const [newPub, setNewPub] = useState({
    name: '',
    name_bn: '',
    website_url: '',
    feed_url: '',
    publisher_type: 'online_portal',
    logo_url: '',
    image_permission: 'og_permitted',
    language: 'bn',
    poll_interval_minutes: 5,
  });
  const [editingPub, setEditingPub] = useState<Publisher | null>(null);
  const [collectingPubId, setCollectingPubId] = useState<string | null>(null);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [sliderSettings, setSliderSettings] = useState({
    logo_slider_enabled: 'true',
    logo_slider_speed: '38',
    logo_slider_pause_hover: 'true',
    rss_global_interval_override: '0',
  });
  const [priorityFilterOnly, setPriorityFilterOnly] = useState(false);

  const [analyticsData, setAnalyticsData] = useState<{
    summary: Record<string, number>;
    byDevice: Array<{ label: string; count: number }>;
    byReferrer: Array<{ label: string; count: number }>;
    byDivision: Array<{ divisionId: string; count: number }>;
    topPages: Array<{ path: string; views: number }>;
    publisherPerformance: Array<{ publisherName: string; articleCount: number; totalViews: number }>;
  } | null>(null);

  const [adsData, setAdsData] = useState<{
    placements: Array<{ id: string; name: string; size: string; location: string; is_enabled: number; network_provider: string }>;
    campaigns: Array<{
      id: string;
      title: string;
      company_name: string;
      placement_id: string;
      placement_name: string;
      target_url: string;
      banner_image_url: string | null;
      creatives: AdCreativeItem[];
      animation_style: AdAnimationStyle;
      slide_interval_ms: number;
      headline_bn: string;
      headline_en: string | null;
      cta_label_bn: string;
      cta_label_en: string | null;
      budget_bdt: number;
      impressions: number;
      clicks: number;
      manual_revenue_bdt: number;
      is_active: number;
      is_sponsored_content: number;
    }>;
    inquiries: AdInquiry[];
    adSettings: Record<string, string>;
  } | null>(null);
  const [editingAdId, setEditingAdId] = useState<string | null>(null);
  const [adConfigForm, setAdConfigForm] = useState({
    ad_notify_email: 'modernclothstore1983@gmail.com',
    ad_google_form_url: '',
  });
  const [uploadSizePreset, setUploadSizePreset] = useState('970x250');
  const [uploadDevice, setUploadDevice] = useState<AdDeviceTarget>('desktop');
  const [uploadAlt, setUploadAlt] = useState('');
  const [uploadingAdImages, setUploadingAdImages] = useState(false);
  const [newAd, setNewAd] = useState<{
    title: string;
    company_name: string;
    contact_email: string;
    placement_id: string;
    headline_bn: string;
    headline_en: string;
    cta_label_bn: string;
    cta_label_en: string;
    target_url: string;
    budget_bdt: number;
    is_sponsored_content: boolean;
    animation_style: AdAnimationStyle;
    slide_interval_ms: number;
    creatives: AdCreativeItem[];
  }>({
    title: '',
    company_name: '',
    contact_email: '',
    placement_id: 'homepage_hero_ad',
    headline_bn: '',
    headline_en: '',
    cta_label_bn: 'বিস্তারিত দেখুন',
    cta_label_en: 'Learn More',
    target_url: '/advertise',
    budget_bdt: 25000,
    is_sponsored_content: false,
    animation_style: 'fade_slide',
    slide_interval_ms: 4500,
    creatives: [],
  });

  const [marketingList, setMarketingList] = useState<
    Array<{ id: string; name: string; channel: string; utm_source: string; utm_medium: string; utm_campaign: string; target_path: string; promo_banner_text: string | null; visits: number }>
  >([]);
  const [newMkt, setNewMkt] = useState({
    name: '',
    channel: 'Facebook',
    utm_source: 'facebook',
    utm_medium: 'social',
    utm_campaign: '',
    target_path: '/',
    promo_banner_text: '',
  });

  const [staffData, setStaffData] = useState<{
    users: Array<{ id: string; email: string; full_name: string; role_id: string; role_name: string; is_active: number; two_factor_enabled: number; last_login_at: string | null }>;
    logs: Array<{ id: number; user_email: string; action: string; target_type: string; details: string; created_at: string }>;
  } | null>(null);
  const [newStaff, setNewStaff] = useState({ email: '', full_name: '', role_id: 'news_editor', password: '', two_factor_enabled: false });
  const [totpReveal, setTotpReveal] = useState<{ email: string; secret: string; otpauthUri: string } | null>(null);

  const [settingsData, setSettingsData] = useState<{
    settings: Array<{ key: string; value: string }>;
    corrections: Array<{ id: string; publisher_name: string; requester_email: string; request_type: string; details: string; status: string; created_at: string }>;
  } | null>(null);
  const [settingsForm, setSettingsForm] = useState<Record<string, string>>({});

  const authHeaders = useCallback(
    () => ({
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    }),
    [token]
  );

  const canAccess = (perm: string) =>
    user.permissions.includes('*') || user.permissions.includes(perm);

  const loadTab = useCallback(async () => {
    try {
      if (tab === 'overview') {
        const [ovRes, pubRes, actRes] = await Promise.all([
          fetch(`/api/admin/overview?days=${dateDays}`, { headers: authHeaders() }),
          fetch('/api/admin/publishers', { headers: authHeaders() }),
          fetch(`/api/admin/reader-activity?days=${dateDays}`, { headers: authHeaders() }),
        ]);
        if (ovRes.ok) setOverview(await ovRes.json());
        if (pubRes.ok) {
          const pj = await pubRes.json();
          setPublishers(pj.publishers || []);
          setPubLogs(pj.logs || []);
          setLastCollectedAt(pj.lastCollectedAt || null);
          setLastSyncAt(pj.lastSyncAt || null);
        }
        if (actRes.ok) setReaderActivity(await actRes.json());
      } else if (tab === 'activity') {
        const res = await fetch(`/api/admin/reader-activity?days=${dateDays}`, { headers: authHeaders() });
        if (res.ok) setReaderActivity(await res.json());
      } else if (tab === 'news') {
        const res = await fetch(`/api/admin/news?status=${newsFilter}`, { headers: authHeaders() });
        if (res.ok) {
          const j = await res.json();
          setNewsList(j.articles || []);
          setClusters(j.clusters || []);
        }
      } else if (tab === 'publishers') {
        const [pubRes, covRes, setRes] = await Promise.all([
          fetch('/api/admin/publishers', { headers: authHeaders() }),
          fetch('/api/admin/coverage', { headers: authHeaders() }),
          canAccess('settings:read') ? fetch('/api/admin/settings', { headers: authHeaders() }) : Promise.resolve(null),
        ]);
        if (pubRes.ok) {
          const j = await pubRes.json();
          setPublishers(j.publishers || []);
          setPubLogs(j.logs || []);
          setLastCollectedAt(j.lastCollectedAt || null);
          setLastSyncAt(j.lastSyncAt || null);
        }
        if (covRes.ok) {
          setCoverageReport(await covRes.json());
        }
        if (setRes && setRes.ok) {
          const sj = await setRes.json();
          const map: Record<string, string> = {};
          for (const s of sj.settings || []) map[s.key] = s.value;
          setSliderSettings({
            logo_slider_enabled: map.logo_slider_enabled || 'true',
            logo_slider_speed: map.logo_slider_speed || '38',
            logo_slider_pause_hover: map.logo_slider_pause_hover || 'true',
            rss_global_interval_override: map.rss_global_interval_override || '0',
          });
        }
      } else if (tab === 'analytics') {
        const res = await fetch(`/api/admin/analytics?days=${dateDays}`, { headers: authHeaders() });
        if (res.ok) setAnalyticsData(await res.json());
      } else if (tab === 'ads') {
        const res = await fetch('/api/admin/ads', { headers: authHeaders() });
        if (res.ok) {
          const j = await res.json();
          setAdsData(j);
          if (j.adSettings) {
            setAdConfigForm({
              ad_notify_email: j.adSettings.ad_notify_email || 'modernclothstore1983@gmail.com',
              ad_google_form_url: j.adSettings.ad_google_form_url || '',
            });
          }
        }
      } else if (tab === 'marketing') {
        const res = await fetch('/api/admin/marketing', { headers: authHeaders() });
        if (res.ok) setMarketingList((await res.json()).campaigns || []);
      } else if (tab === 'users') {
        const res = await fetch('/api/admin/users', { headers: authHeaders() });
        if (res.ok) setStaffData(await res.json());
      } else if (tab === 'settings') {
        const res = await fetch('/api/admin/settings', { headers: authHeaders() });
        if (res.ok) {
          const j = await res.json();
          setSettingsData(j);
          const obj: Record<string, string> = {};
          for (const s of j.settings || []) obj[s.key] = s.value;
          setSettingsForm(obj);
        }
      }
    } catch {
      // ignore
    }
  }, [tab, dateDays, newsFilter, authHeaders]);

  useEffect(() => {
    void loadTab();
  }, [loadTab]);

  const notify = (msg: string) => {
    setStatusBanner(msg);
    setTimeout(() => setStatusBanner(null), 5000);
  };

  const navItems: Array<{ id: AdminTab; group: string; label: string; icon: React.ReactNode; show: boolean }> = [
    { id: 'overview', group: 'Command', label: t('সারসংক্ষেপ ও ফিড', 'Overview & Feeds'), icon: <LayoutDashboard className="w-4 h-4" />, show: true },
    { id: 'daily_report', group: 'Command', label: t('দৈনিক প্রতিবেদন', 'Daily Report'), icon: <FileSpreadsheet className="w-4 h-4" />, show: canAccess('analytics:read') },
    { id: 'activity', group: 'Command', label: t('পাঠক কার্যকলাপ ও লিংক', 'Reader Activity'), icon: <Activity className="w-4 h-4" />, show: canAccess('*') },

    { id: 'website_content', group: 'CMS & News', label: t('ওয়েবসাইট, লেআউট ও প্রতিষ্ঠাতা', 'Site, Layout & Founder'), icon: <Layout className="w-4 h-4" />, show: canAccess('settings:read') || canAccess('about:write') },
    { id: 'publishers', group: 'CMS & News', label: t('সংবাদমাধ্যম (Top-10 ও সকল)', 'Publishers & Priority'), icon: <Rss className="w-4 h-4" />, show: canAccess('publishers:read') },
    { id: 'categories', group: 'CMS & News', label: t('বিভাগ ও সাব-টপিক', 'Categories & Topics'), icon: <FolderKanban className="w-4 h-4" />, show: canAccess('categories:write') || canAccess('news:read') },
    { id: 'news', group: 'CMS & News', label: t('সংবাদ ও এআই কিউ', 'News & AI Queue'), icon: <Newspaper className="w-4 h-4" />, show: canAccess('news:read') },
    { id: 'media', group: 'CMS & News', label: t('মিডিয়া লাইব্রেরি', 'Media Library'), icon: <ImagePlus className="w-4 h-4" />, show: canAccess('media:read') || canAccess('about:write') || canAccess('ads:read') },

    { id: 'analytics', group: 'Growth & Ads', label: t('ভিজিটর অ্যানালিটিক্স', 'Visitor Analytics'), icon: <BarChart3 className="w-4 h-4" />, show: canAccess('analytics:read') },
    { id: 'ads', group: 'Growth & Ads', label: t('বিজ্ঞাপন ও আয়', 'Ads & Revenue'), icon: <Megaphone className="w-4 h-4" />, show: canAccess('ads:read') },
    { id: 'marketing', group: 'Growth & Ads', label: t('মার্কেটিং ও ইউটিএম', 'Marketing & UTM'), icon: <Globe className="w-4 h-4" />, show: canAccess('marketing:read') },
    { id: 'seo', group: 'Growth & Ads', label: t('SEO ও গুগল র‍্যাংকিং', 'SEO & Google Ranking'), icon: <Search className="w-4 h-4" />, show: canAccess('settings:read') },
    { id: 'contacts', group: 'Growth & Ads', label: t('যোগাযোগ ইনবক্স', 'Contact Inbox'), icon: <Inbox className="w-4 h-4" />, show: canAccess('*') || canAccess('settings:read') },

    { id: 'users', group: 'Governance', label: t('স্টাফ ও ১১টি রোল', 'Staff & 11 Roles'), icon: <Users className="w-4 h-4" />, show: canAccess('*') },
    { id: 'security', group: 'Governance', label: t('নিরাপত্তা ও সেশন', 'Security & Sessions'), icon: <Lock className="w-4 h-4" />, show: canAccess('*') },
    { id: 'health', group: 'Governance', label: t('সিস্টেম হেলথ মনিটর', 'System Health'), icon: <HeartPulse className="w-4 h-4" />, show: canAccess('health:read') || canAccess('*') },
    { id: 'backups', group: 'Governance', label: t('ব্যাকআপ ও রিকভারি', 'Backups & Integrity'), icon: <Database className="w-4 h-4" />, show: canAccess('*') },
    { id: 'integrations', group: 'Governance', label: t('API ও সিস্টেম লগ', 'APIs & System Logs'), icon: <KeyRound className="w-4 h-4" />, show: canAccess('*') },
    { id: 'settings', group: 'Governance', label: t('সংশোধন ও সেটিংস', 'Corrections & Raw Config'), icon: <Settings className="w-4 h-4" />, show: canAccess('settings:read') },
  ];

  // Handlers
  const updateArticle = async (id: string, patch: Record<string, unknown>) => {
    const res = await fetch(`/api/admin/news/${id}`, {
      method: 'PATCH',
      headers: authHeaders(),
      body: JSON.stringify(patch),
    });
    if (res.ok) {
      notify('Article updated');
      onPublicDataChanged();
      void loadTab();
    }
  };

  const runAiAnalyze = async (id: string) => {
    setAiBusyId(id);
    try {
      const res = await fetch(`/api/admin/ai/analyze/${id}`, { method: 'POST', headers: authHeaders() });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error || 'AI analysis failed');
      notify('AI summary & verification flags updated via gemini-4-hydrogen');
      onPublicDataChanged();
      void loadTab();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'AI error');
    } finally {
      setAiBusyId(null);
    }
  };

  const runClusterCompare = async (clusterId: string) => {
    setAiBusyId(clusterId);
    try {
      const res = await fetch(`/api/admin/ai/compare-cluster/${clusterId}`, { method: 'POST', headers: authHeaders() });
      const j = await res.json();
      if (!res.ok) throw new Error(j.error || 'Cluster compare failed');
      notify('Multi-source comparison updated');
      onPublicDataChanged();
      void loadTab();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Compare error');
    } finally {
      setAiBusyId(null);
    }
  };

  const triggerCollect = async (pubId: string) => {
    setCollectingPubId(pubId);
    try {
      const res = await fetch(`/api/admin/publishers/${pubId}/collect`, { method: 'POST', headers: authHeaders() });
      const j = await res.json();
      notify(`${j.publisherName}: ${j.message}`);
      onPublicDataChanged();
      void loadTab();
    } finally {
      setCollectingPubId(null);
    }
  };

  const handleDownloadCsv = async () => {
    const res = await fetch('/api/admin/analytics/export.csv', { headers: authHeaders() });
    if (!res.ok) return;
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'next-news-bd-analytics.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="min-h-screen bg-slate-100 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex">
      {/* Sidebar */}
      <aside className="w-64 shrink-0 bg-[#0B192C] text-slate-200 hidden md:flex flex-col border-r border-slate-800">
        <div className="h-16 px-5 flex items-center justify-between border-b border-slate-800">
          <span className="font-display text-base font-extrabold tracking-tight text-white">
            NEXT NEWS <span className="text-[#C8102E]">BD</span>
          </span>
          <span className="text-[11px] font-mono text-slate-400">ADMIN</span>
        </div>

        <nav aria-label="Admin Navigation" className="flex-1 p-3 space-y-1">
          {navItems
            .filter((n) => n.show)
            .map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 text-sm font-medium rounded-md transition-colors ${
                  tab === item.id
                    ? 'bg-[#C8102E] text-white'
                    : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            ))}
        </nav>

        <div className="p-4 border-t border-slate-800 space-y-3 text-xs">
          <div>
            <div className="font-semibold text-white truncate">{user.fullName}</div>
            <div className="text-slate-400">{user.roleName}</div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => navigateTo('/')}
              className="flex-1 px-2.5 py-1.5 bg-slate-800 hover:bg-slate-700 rounded text-center"
            >
              Public Site
            </button>
            <button
              type="button"
              onClick={onLogout}
              className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 bg-slate-800 hover:bg-rose-800 rounded"
              aria-label="Sign Out"
            >
              <LogOut className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Workspace */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Breadcrumb Bar */}
        <header className="h-16 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 md:px-6 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <Shield className="w-4 h-4 text-[#C8102E] shrink-0" aria-hidden="true" />
            <span className="text-sm font-semibold text-slate-800 dark:text-slate-200 truncate">
              NEXT NEWS BD / {navItems.find((n) => n.id === tab)?.label}
            </span>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            {/* Language Switcher inside Super Admin Header */}
            <div className="inline-flex items-center rounded-md border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 p-0.5">
              <Languages className="w-3.5 h-3.5 text-slate-500 mx-1 hidden sm:block" aria-hidden="true" />
              <button
                type="button"
                onClick={() => setLang('bn')}
                className={`px-2 py-1 text-xs font-semibold rounded ${
                  lang === 'bn' ? 'bg-[#0B192C] text-white dark:bg-[#C8102E]' : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                বাংলা
              </button>
              <button
                type="button"
                onClick={() => setLang('en')}
                className={`px-2 py-1 text-xs font-semibold rounded ${
                  lang === 'en' ? 'bg-[#0B192C] text-white dark:bg-[#C8102E]' : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                English
              </button>
            </div>

            <select
              aria-label={t('সময়সীমা নির্বাচন', 'Date Filter')}
              value={dateDays}
              onChange={(e) => setDateDays(Number(e.target.value))}
              className="px-2.5 py-1.5 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-md"
            >
              <option value={1}>{t('আজ (২৪ ঘণ্টা)', 'Today (24h)')}</option>
              <option value={7}>{t('গত ৭ দিন', 'Last 7 Days')}</option>
              <option value={30}>{t('গত ৩০ দিন', 'Last 30 Days')}</option>
              <option value={365}>{t('গত ১ বছর', 'Last Year')}</option>
            </select>

            <button
              type="button"
              onClick={() => void loadTab()}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium border border-slate-300 dark:border-slate-700 rounded-md hover:border-[#C8102E]"
              title={t('রিফ্রেশ', 'Refresh')}
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span className="hidden lg:inline">{t('রিফ্রেশ', 'Refresh')}</span>
            </button>

            <button
              type="button"
              onClick={() => navigateTo('/')}
              className="md:hidden px-2.5 py-1.5 text-xs font-medium border border-slate-300 dark:border-slate-700 rounded"
            >
              {t('সাইট', 'Site')}
            </button>
            <button
              type="button"
              onClick={onLogout}
              className="px-3 py-1.5 text-xs font-semibold text-white bg-[#0B192C] hover:bg-[#C8102E] rounded-md whitespace-nowrap"
            >
              {t('লগআউট', 'Sign Out')}
            </button>
          </div>
        </header>

        {/* Mobile Tab Switcher */}
        <div className="md:hidden flex overflow-x-auto gap-1.5 p-2 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800">
          {navItems
            .filter((n) => n.show)
            .map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded whitespace-nowrap ${
                  tab === item.id ? 'bg-[#C8102E] text-white' : 'bg-slate-100 dark:bg-slate-800'
                }`}
              >
                {item.label}
              </button>
            ))}
        </div>

        {statusBanner && (
          <div className="mx-6 mt-4 p-3 text-xs font-medium bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200 rounded-md">
            {statusBanner}
          </div>
        )}

        <main className="p-6 space-y-6 flex-1 overflow-y-auto">
          {/* TAB 1: OVERVIEW */}
          {tab === 'overview' && overview && (
            <div className="space-y-6">
              {/* Last News Collection & Sync Timestamp Strip */}
              <div className="p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg flex flex-wrap items-center justify-between gap-4">
                <div className="flex flex-wrap items-center gap-6">
                  <div className="flex items-center gap-2.5">
                    <Clock className="w-5 h-5 text-[#C8102E]" aria-hidden="true" />
                    <div>
                      <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                        {t('সর্বশেষ নিউজ সংগ্রহের সময়', 'Last News Collected At')}
                      </div>
                      <div className="text-sm font-bold text-slate-900 dark:text-white font-mono-tabular">
                        {lastCollectedAt ? formatTime(lastCollectedAt, 'full') : t('তথ্য নেই', 'Not yet collected')}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <RefreshCw className="w-4 h-4 text-emerald-600" aria-hidden="true" />
                    <div>
                      <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                        {t('সর্বশেষ ফিড সিঙ্ক', 'Last Successful Feed Sync')}
                      </div>
                      <div className="text-sm font-bold text-slate-900 dark:text-white font-mono-tabular">
                        {lastSyncAt ? formatTime(lastSyncAt, 'full') : t('তথ্য নেই', 'Pending')}
                      </div>
                    </div>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setTab('publishers')}
                    className="px-3 py-1.5 text-xs font-semibold border border-slate-300 dark:border-slate-700 rounded-md hover:border-[#C8102E]"
                  >
                    {t('সব প্ল্যাটফর্ম ও সময়সূচি দেখুন', 'View All Platforms & Times')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setTab('activity')}
                    className="px-3 py-1.5 text-xs font-semibold text-white bg-[#C8102E] hover:bg-[#0B192C] rounded-md"
                  >
                    {t('পাঠক কার্যকলাপ ও লিংক ট্র্যাকার', 'Reader Activity & Links')}
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                {[
                  { label: t('আজকের ভিজিটর (প্রকৃত)', 'Visitors Today (Real)'), val: overview.metrics.totalVisitorsToday },
                  { label: t('সক্রিয় পাঠক (১৫মি.)', 'Active Readers (15m)'), val: overview.metrics.activeRealtimeVisitors },
                  { label: t('মোট পেজ ভিউ', 'Total Page Views'), val: overview.metrics.totalPageViews },
                  { label: t('প্রকাশিত সংবাদ', 'Published Stories'), val: overview.metrics.publishedNewsCount },
                  { label: t('আজকের সংগৃহীত সংবাদ', 'Collected Today'), val: overview.metrics.collectedTodayCount },
                  { label: t('সচল সংবাদমাধ্যম', 'Active Publishers'), val: overview.metrics.connectedPublishers },
                  { label: t('অনুমোদনের অপেক্ষায়', 'Pending Editorial Review'), val: overview.metrics.pendingReviews },
                  { label: t('ব্রেকিং নিউজ সচল', 'Breaking News Active'), val: overview.metrics.breakingCount },
                  { label: t('গড় সময় ব্যয় (ভিজিট)', 'Avg Time on Site'), val: formatDurationLabel(readerActivity?.summary.avgDurationSeconds || 0, lang) },
                  { label: t('মোট আউটবাউন্ড লিংক ক্লিক', 'Total Link Clicks'), val: readerActivity?.summary.totalLinkClicks ?? 0 },
                  { label: t('ত্রুটিযুক্ত ফিড সতর্কতা', 'Failed Feed Alerts'), val: overview.metrics.failedPublishers },
                  { label: t('স্পনসরশিপ আয় (BDT)', 'Sponsorship Rev (BDT)'), val: overview.metrics.estimatedRevenueBdt },
                ].map((kpi) => (
                  <div
                    key={kpi.label}
                    className="p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg"
                  >
                    <div className="text-xs text-slate-500 dark:text-slate-400 mb-1">{kpi.label}</div>
                    <div className="text-2xl font-bold font-mono-tabular text-slate-900 dark:text-white">
                      {typeof kpi.val === 'number' ? num(kpi.val) : kpi.val}
                    </div>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* Real Traffic Trend */}
                <div className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg">
                  <h2 className="text-sm font-bold mb-4">Real Recorded Traffic Trend</h2>
                  {overview.dailyTraffic.length === 0 ? (
                    <p className="text-xs text-slate-500 py-8 text-center">
                      No analytics events recorded yet in this range. Visit public pages to record real traffic.
                    </p>
                  ) : (
                    <div className="space-y-2.5">
                      {overview.dailyTraffic.map((d) => {
                        const maxPv = Math.max(1, ...overview.dailyTraffic.map((x) => x.pageviews));
                        return (
                          <div key={d.day} className="space-y-1">
                            <div className="flex justify-between text-xs tabular-nums">
                              <span className="font-mono">{d.day}</span>
                              <span>
                                {d.pageviews} views · {d.visitors} unique sessions
                              </span>
                            </div>
                            <div className="h-2 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                              <div
                                className="h-full bg-[#C8102E] rounded-full"
                                style={{ width: `${Math.max(5, Math.round((d.pageviews / maxPv) * 100))}%` }}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Trending Stories */}
                <div className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg">
                  <h2 className="text-sm font-bold mb-4">Top Performing Stories (Real Views)</h2>
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs text-left">
                      <thead>
                        <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                          <th className="py-2 pr-3">Headline</th>
                          <th className="py-2 px-2">Source</th>
                          <th className="py-2 pl-2 text-right">Views</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {overview.trendingStories.map((st) => (
                          <tr key={st.id}>
                            <td className="py-2 pr-3 font-medium truncate max-w-[240px]">{st.title}</td>
                            <td className="py-2 px-2 text-slate-500 whitespace-nowrap">{st.publisher_name}</td>
                            <td className="py-2 pl-2 text-right font-mono-tabular">{st.view_count}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>

              {/* Overview Snapshot: Connected Platforms Collection Schedule + Live Reader Activity */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg space-y-3">
                  <div className="flex items-center justify-between">
                    <h2 className="text-sm font-bold">
                      {t('সংযুক্ত প্ল্যাটফর্ম ও সর্বশেষ নিউজ সংগ্রহ', 'Connected Platforms & Last Collection Time')}
                    </h2>
                    <button
                      type="button"
                      onClick={() => setTab('publishers')}
                      className="text-xs font-semibold text-[#C8102E] hover:underline"
                    >
                      {t('বিস্তারিত →', 'Full Schedule →')}
                    </button>
                  </div>
                  <div className="overflow-x-auto max-h-80">
                    <table className="w-full text-xs text-left">
                      <thead>
                        <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                          <th className="py-2 pr-2">{t('প্ল্যাটফর্ম', 'Platform')}</th>
                          <th className="py-2 px-2">{t('কানেক্ট', 'Connected')}</th>
                          <th className="py-2 pl-2 text-right">{t('সর্বশেষ নিউজ সংগ্রহ', 'Last News Collected')}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {publishers.slice(0, 10).map((p) => (
                          <tr key={p.id}>
                            <td className="py-2 pr-2 font-semibold">{lang === 'en' ? p.name : p.name_bn}</td>
                            <td className="py-2 px-2 text-slate-500 font-mono-tabular whitespace-nowrap">
                              {p.created_at ? formatTime(p.created_at, 'short') : '—'}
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
                  <div className="flex items-center justify-between">
                    <h2 className="text-sm font-bold">
                      {t('পাঠক কোন নিউজ দেখছেন ও লিংকে ঢুকছেন', 'Live Reader Views, Links & Time Spent')}
                    </h2>
                    <button
                      type="button"
                      onClick={() => setTab('activity')}
                      className="text-xs font-semibold text-[#C8102E] hover:underline"
                    >
                      {t('সম্পূর্ণ ট্র্যাকার →', 'Open Tracker →')}
                    </button>
                  </div>
                  {!readerActivity || readerActivity.recentEvents.length === 0 ? (
                    <p className="text-xs text-slate-500 py-8 text-center">
                      {t('এখনো কোনো পাঠক কার্যকলাপ রেকর্ড হয়নি।', 'No reader activity recorded in this window yet.')}
                    </p>
                  ) : (
                    <div className="space-y-2 max-h-80 overflow-y-auto text-xs">
                      {readerActivity.recentEvents.slice(0, 10).map((ev) => (
                        <div key={ev.id} className="p-2.5 rounded bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <div className="font-semibold text-slate-800 dark:text-slate-200 truncate">
                              {ev.article_title || ev.target_url || ev.page_path}
                            </div>
                            <div className="text-[11px] text-slate-500 flex flex-wrap gap-2 mt-0.5">
                              <span className="font-mono">{ev.event_type}</span>
                              <span>·</span>
                              <span>{ev.device_type}</span>
                              {ev.duration_seconds > 0 && (
                                <>
                                  <span>·</span>
                                  <span>{formatDurationLabel(ev.duration_seconds, lang)}</span>
                                </>
                              )}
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
          )}

          {/* TAB: SUPER ADMIN READER ACTIVITY & LINK TRACKER */}
          {tab === 'activity' && readerActivity && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-bold">
                    {t('লাইভ পাঠক কার্যকলাপ, লিংক ক্লিক ও সময় ব্যয়', 'Live Reader Activity, Clicked Links & Time Spent')}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {t(
                      'ব্যবহারকারীরা কোন কোন সংবাদ দেখছেন, কোন লিংকে প্রবেশ করছেন এবং ওয়েবসাইটে কত সময় কাটাচ্ছেন তার পূর্ণ বিবরণ।',
                      'Detailed tracking of which stories readers view, which outbound/internal links they enter, and how long they spend on site.'
                    )}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void loadTab()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#0B192C] hover:bg-[#C8102E] rounded-md"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>{t('তথ্য রিফ্রেশ করুন', 'Refresh Activity')}</span>
                </button>
              </div>

              {/* KPI Strip */}
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
                {[
                  { icon: <Users className="w-4 h-4 text-[#C8102E]" />, label: t('সক্রিয় পাঠক (১৫মি.)', 'Active Visitors (15m)'), val: num(readerActivity.summary.activeVisitors15m) },
                  { icon: <Activity className="w-4 h-4 text-sky-600" />, label: t('মোট সেশন', 'Unique Sessions'), val: num(readerActivity.summary.uniqueSessions) },
                  { icon: <Eye className="w-4 h-4 text-emerald-600" />, label: t('সংবাদ পাঠ (ভিউ)', 'News Views'), val: num(readerActivity.summary.totalNewsViews) },
                  { icon: <Link2 className="w-4 h-4 text-amber-600" />, label: t('লিংক ক্লিক', 'Link Clicks'), val: num(readerActivity.summary.totalLinkClicks) },
                  { icon: <Timer className="w-4 h-4 text-indigo-600" />, label: t('মোট সময় ব্যয়', 'Total Time on Site'), val: formatDurationLabel(readerActivity.summary.totalDurationSeconds, lang) },
                  { icon: <Clock className="w-4 h-4 text-rose-600" />, label: t('গড় সময় / ভিজিট', 'Avg Time / Visit'), val: formatDurationLabel(readerActivity.summary.avgDurationSeconds, lang) },
                ].map((stat) => (
                  <div key={stat.label} className="p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg space-y-1">
                    <div className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                      {stat.icon}
                      <span>{stat.label}</span>
                    </div>
                    <div className="text-xl font-bold font-mono-tabular text-slate-900 dark:text-white">
                      {stat.val}
                    </div>
                  </div>
                ))}
              </div>

              {/* Grid: Viewed News + Clicked Links */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* 1. Which News Users Are Viewing */}
                <div className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg space-y-3">
                  <h3 className="text-sm font-bold flex items-center gap-2">
                    <Eye className="w-4 h-4 text-[#C8102E]" />
                    <span>{t('ব্যবহারকারীরা কোন কোন নিউজ দেখছেন', 'News Articles Viewed by Users')}</span>
                  </h3>
                  {readerActivity.viewedNews.length === 0 ? (
                    <p className="text-xs text-slate-500 py-6 text-center">
                      {t('এই সময়সীমায় এখনো কোনো সংবাদ দেখা হয়নি।', 'No article views recorded yet in this period.')}
                    </p>
                  ) : (
                    <div className="overflow-x-auto max-h-96">
                      <table className="w-full text-xs text-left">
                        <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                          <tr>
                            <th className="py-2 pr-2">{t('সংবাদ ও প্রকাশক', 'Article & Publisher')}</th>
                            <th className="py-2 px-2 text-right">{t('ভিউ', 'Views')}</th>
                            <th className="py-2 px-2 text-right">{t('গড় সময়', 'Avg Time')}</th>
                            <th className="py-2 pl-2 text-right">{t('সর্বশেষ দেখা', 'Last Viewed')}</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                          {readerActivity.viewedNews.map((item) => (
                            <tr key={item.id}>
                              <td className="py-2.5 pr-2 max-w-[230px]">
                                <a
                                  href={`/article/${item.id}`}
                                  onClick={(e) => {
                                    e.preventDefault();
                                    navigateTo(`/article/${item.id}`);
                                  }}
                                  className="font-semibold text-slate-900 dark:text-slate-100 hover:text-[#C8102E] line-clamp-2"
                                >
                                  {item.title}
                                </a>
                                <div className="text-[11px] text-slate-500">{item.publisher_name}</div>
                              </td>
                              <td className="py-2.5 px-2 text-right font-mono-tabular">{num(item.recent_views)}</td>
                              <td className="py-2.5 px-2 text-right font-mono-tabular whitespace-nowrap">
                                {formatDurationLabel(item.avg_duration_seconds, lang)}
                              </td>
                              <td className="py-2.5 pl-2 text-right font-mono-tabular text-slate-500 whitespace-nowrap">
                                {formatTime(item.last_viewed_at, 'short')}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>

                {/* 2. Which Links Users Are Clicking / Entering */}
                <div className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg space-y-3">
                  <h3 className="text-sm font-bold flex items-center gap-2">
                    <Link2 className="w-4 h-4 text-[#C8102E]" />
                    <span>{t('ব্যবহারকারীরা কোন কোন লিংকে ঢুকছেন', 'Links Entered / Clicked by Users')}</span>
                  </h3>
                  {readerActivity.clickedLinks.length === 0 ? (
                    <p className="text-xs text-slate-500 py-6 text-center">
                      {t('এই সময়সীমায় এখনো কোনো আউটবাউন্ড লিংক ক্লিক রেকর্ড হয়নি।', 'No outbound link clicks recorded yet in this period.')}
                    </p>
                  ) : (
                    <div className="overflow-x-auto max-h-96">
                      <table className="w-full text-xs text-left">
                        <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                          <tr>
                            <th className="py-2 pr-2">{t('টার্গেট লিংক ও সংবাদ', 'Target Link & Source')}</th>
                            <th className="py-2 px-2 text-right">{t('ক্লিক', 'Clicks')}</th>
                            <th className="py-2 pl-2 text-right">{t('সর্বশেষ সময়', 'Last Clicked')}</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                          {readerActivity.clickedLinks.map((lnk, idx) => (
                            <tr key={`${lnk.target_url}-${idx}`}>
                              <td className="py-2.5 pr-2 max-w-[260px]">
                                <a
                                  href={lnk.target_url}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="font-mono text-[11px] text-[#C8102E] hover:underline break-all inline-flex items-center gap-1"
                                >
                                  <span className="line-clamp-1">{lnk.target_url}</span>
                                  <ExternalLink className="w-3 h-3 shrink-0" />
                                </a>
                                <div className="text-[11px] text-slate-500 truncate">
                                  {lnk.article_title || lnk.page_path}
                                  {lnk.publisher_name ? ` (${lnk.publisher_name})` : ''}
                                </div>
                              </td>
                              <td className="py-2.5 px-2 text-right font-mono-tabular">{num(lnk.clicks)}</td>
                              <td className="py-2.5 pl-2 text-right font-mono-tabular text-slate-500 whitespace-nowrap">
                                {formatTime(lnk.last_clicked_at, 'short')}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>

              {/* 3. Visitor Sessions & Time Spent on Website */}
              <div className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg space-y-3">
                <h3 className="text-sm font-bold flex items-center gap-2">
                  <Timer className="w-4 h-4 text-[#C8102E]" />
                  <span>{t('ভিজিটর সেশন ও ওয়েবসাইটে ব্যয়কৃত সময়', 'Visitor Sessions & Total Time Spent on Website')}</span>
                </h3>
                {readerActivity.sessions.length === 0 ? (
                  <p className="text-xs text-slate-500 py-4 text-center">
                    {t('কোনো সেশন পাওয়া যায়নি।', 'No active sessions recorded yet.')}
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs text-left">
                      <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                        <tr>
                          <th className="py-2 pr-3">{t('সেশন আইডি', 'Session')}</th>
                          <th className="py-2 px-2">{t('ডিভাইস / উৎস', 'Device / Referrer')}</th>
                          <th className="py-2 px-2 text-right">{t('পেজ সংখ্যা', 'Pages')}</th>
                          <th className="py-2 px-2 text-right">{t('মোট সময় ব্যয়', 'Time Spent')}</th>
                          <th className="py-2 px-2">{t('সর্বশেষ পেজ', 'Last Page')}</th>
                          <th className="py-2 pl-2 text-right">{t('সর্বশেষ সক্রিয়', 'Last Active')}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {readerActivity.sessions.map((s) => (
                          <tr key={s.session_hash}>
                            <td className="py-2 pr-3 font-mono text-[11px]">{s.session_hash.slice(0, 12)}</td>
                            <td className="py-2 px-2 capitalize">
                              {s.device_type} · {s.referrer_source}
                            </td>
                            <td className="py-2 px-2 text-right font-mono-tabular">{num(s.pages_visited)}</td>
                            <td className="py-2 px-2 text-right font-mono-tabular font-semibold text-emerald-700 dark:text-emerald-400">
                              {formatDurationLabel(s.total_duration_seconds, lang)}
                            </td>
                            <td className="py-2 px-2 font-mono text-[11px] truncate max-w-[180px]">{s.last_path}</td>
                            <td className="py-2 pl-2 text-right font-mono-tabular text-slate-500 whitespace-nowrap">
                              {formatTime(s.last_seen_at, 'short')}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* 4. Chronological Recent Reader Event Stream */}
              <div className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg space-y-3">
                <h3 className="text-sm font-bold">{t('সাম্প্রতিক পাঠক ইভেন্ট লগ (সময়ানুক্রমিক)', 'Recent Reader Event Stream')}</h3>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                      <tr>
                        <th className="py-2 pr-2">{t('সময় (BST)', 'Time (BST)')}</th>
                        <th className="py-2 px-2">{t('ধরন', 'Event')}</th>
                        <th className="py-2 px-2">{t('পেজ / সংবাদ / ক্লিককৃত লিংক', 'Page / Article / Clicked Link')}</th>
                        <th className="py-2 px-2 text-right">{t('সময় ব্যয়', 'Duration')}</th>
                        <th className="py-2 pl-2 text-right">{t('সেশন', 'Session')}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {readerActivity.recentEvents.map((ev) => (
                        <tr key={ev.id}>
                          <td className="py-2 pr-2 font-mono-tabular text-slate-500 whitespace-nowrap">
                            {formatTime(ev.created_at, 'short')}
                          </td>
                          <td className="py-2 px-2 font-mono font-semibold">{ev.event_type}</td>
                          <td className="py-2 px-2 max-w-md truncate">
                            {ev.target_url ? (
                              <span className="text-[#C8102E] font-mono">{ev.target_url}</span>
                            ) : ev.article_title ? (
                              <span>{ev.article_title}</span>
                            ) : (
                              <span className="font-mono text-slate-600 dark:text-slate-400">{ev.page_path}</span>
                            )}
                          </td>
                          <td className="py-2 px-2 text-right font-mono-tabular">
                            {ev.duration_seconds > 0 ? formatDurationLabel(ev.duration_seconds, lang) : '—'}
                          </td>
                          <td className="py-2 pl-2 text-right font-mono text-[11px] text-slate-400">
                            {ev.session_hash.slice(0, 8)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: NEWS & AI EDITORIAL QUEUE */}
          {tab === 'news' && (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-2">
                  {(['all', 'editorial_review', 'published'] as const).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setNewsFilter(st)}
                      className={`px-3.5 py-1.5 text-xs font-semibold rounded-md ${
                        newsFilter === st
                          ? 'bg-[#0B192C] text-white'
                          : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800'
                      }`}
                    >
                      {st === 'all' ? 'All Stories' : st === 'editorial_review' ? 'Pending Editorial Review' : 'Published'}
                    </button>
                  ))}
                </div>
              </div>

              {/* Multi-Source Clusters */}
              {clusters.length > 0 && (
                <div className="p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg space-y-2">
                  <h2 className="text-sm font-bold">Multi-Source Story Clusters (AI Conflict Check)</h2>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {clusters.map((cl) => (
                      <div key={cl.id} className="p-3 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="text-xs font-semibold truncate">{cl.topic_title_bn}</div>
                          <div className="text-[11px] text-slate-500 truncate">
                            {cl.conflict_summary || 'No conflict analysis run yet'}
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={aiBusyId === cl.id}
                          onClick={() => void runClusterCompare(cl.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold bg-[#0B192C] text-white rounded whitespace-nowrap shrink-0"
                        >
                          <Sparkles className="w-3.5 h-3.5" />
                          <span>{aiBusyId === cl.id ? 'Comparing...' : 'AI Compare'}</span>
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Edit Modal Inline */}
              {editingArticle && (
                <div className="p-5 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg space-y-3">
                  <h3 className="text-sm font-bold">Edit Permitted Story Metadata</h3>
                  <input
                    value={editingArticle.title}
                    onChange={(e) => setEditingArticle({ ...editingArticle, title: e.target.value })}
                    className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded"
                  />
                  <textarea
                    rows={3}
                    value={editingArticle.ai_summary || ''}
                    onChange={(e) => setEditingArticle({ ...editingArticle, ai_summary: e.target.value })}
                    className="w-full px-3 py-2 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded"
                  />
                  <div className="flex flex-wrap items-center gap-3">
                    <select
                      value={editingArticle.category_id}
                      onChange={(e) => setEditingArticle({ ...editingArticle, category_id: e.target.value })}
                      className="px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded"
                    >
                      {NEWS_CATEGORIES.filter((c) => c.id !== 'latest' && c.id !== 'top').map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.nameBn} ({c.nameEn})
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() => {
                        void updateArticle(editingArticle.id, {
                          title: editingArticle.title,
                          ai_summary: editingArticle.ai_summary,
                          category_id: editingArticle.category_id,
                        });
                        setEditingArticle(null);
                      }}
                      className="px-4 py-2 text-xs font-semibold text-white bg-[#C8102E] rounded"
                    >
                      Save Changes
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingArticle(null)}
                      className="px-4 py-2 text-xs border border-slate-300 dark:border-slate-700 rounded"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}

              {/* News Table */}
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400">
                    <tr>
                      <th className="p-3">Headline & Review Reason</th>
                      <th className="p-3">Publisher</th>
                      <th className="p-3">Status</th>
                      <th className="p-3">Published (BST)</th>
                      <th className="p-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {newsList.map((art) => (
                      <tr key={art.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                        <td className="p-3 max-w-md">
                          <div className="font-semibold text-slate-900 dark:text-slate-100">{art.title}</div>
                          {art.review_reasons?.length > 0 && (
                            <div className="text-[11px] text-amber-700 dark:text-amber-400 mt-0.5">
                              Review Trigger: {art.review_reasons[0]}
                            </div>
                          )}
                        </td>
                        <td className="p-3 whitespace-nowrap">{art.publisher_name}</td>
                        <td className="p-3 whitespace-nowrap">
                          <span
                            className={`font-semibold ${
                              art.status === 'published'
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : art.status === 'editorial_review'
                                  ? 'text-amber-700 dark:text-amber-400'
                                  : 'text-rose-700'
                            }`}
                          >
                            {art.status}
                          </span>
                          {art.is_breaking && <span className="ml-2 text-[#C8102E] font-bold">[BREAKING]</span>}
                        </td>
                        <td className="p-3 whitespace-nowrap font-mono-tabular">
                          {formatTime(art.published_at, 'short')}
                        </td>
                        <td className="p-3 text-right whitespace-nowrap space-x-1.5">
                          {art.status !== 'published' && (
                            <button
                              type="button"
                              onClick={() => void updateArticle(art.id, { status: 'published', verification_status: 'editor_verified' })}
                              className="inline-flex items-center gap-1 px-2 py-1 bg-emerald-600 text-white rounded"
                              title="Approve & Publish"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>Approve</span>
                            </button>
                          )}
                          {art.status === 'published' && (
                            <button
                              type="button"
                              onClick={() => void updateArticle(art.id, { is_breaking: !art.is_breaking, breaking_priority: !art.is_breaking ? 9 : 0 })}
                              className="px-2 py-1 border border-slate-300 dark:border-slate-700 rounded hover:border-[#C8102E]"
                            >
                              {art.is_breaking ? 'Unbreak' : 'Make Breaking'}
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={aiBusyId === art.id}
                            onClick={() => void runAiAnalyze(art.id)}
                            className="inline-flex items-center gap-1 px-2 py-1 bg-[#0B192C] text-white rounded"
                          >
                            <Sparkles className="w-3 h-3" />
                            <span>{aiBusyId === art.id ? '...' : 'AI Assist'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingArticle(art)}
                            className="px-2 py-1 border border-slate-300 dark:border-slate-700 rounded"
                          >
                            Edit
                          </button>
                          {canAccess('news:approve') && (
                            <button
                              type="button"
                              onClick={async () => {
                                await fetch(`/api/admin/news/${art.id}`, { method: 'DELETE', headers: authHeaders() });
                                onPublicDataChanged();
                                void loadTab();
                              }}
                              aria-label={`Delete ${art.title}`}
                              className="p-1 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950 rounded"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 3: PUBLISHERS, COVERAGE REPORT & LOGO CAROUSEL */}
          {tab === 'publishers' && (
            <div className="space-y-6">
              {/* Internal Publisher Coverage Dashboard */}
              {coverageReport && (
                <div className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h2 className="text-base font-bold">
                        {t('সংবাদমাধ্যম কভারেজ ও মূল ছবির প্রতিবেদন', 'Internal Publisher Coverage & Original Image Report')}
                      </h2>
                      <p className="text-xs text-slate-500">
                        {t('লাইভ সংগ্রহ অবস্থা, ছবির প্রাপ্যতা এবং ফিড ডায়াগনস্টিকস', 'Live collection health, image availability rate, and feed diagnostics')}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        disabled={bulkBusy}
                        onClick={async () => {
                          setBulkBusy(true);
                          try {
                            const res = await fetch('/api/admin/publishers/collect-all', { method: 'POST', headers: authHeaders() });
                            const j = await res.json();
                            notify(`Synced all active feeds: ${j.totalInserted ?? 0} new articles, ${j.totalImagesAttached ?? 0} original images`);
                            onPublicDataChanged();
                            void loadTab();
                          } finally {
                            setBulkBusy(false);
                          }
                        }}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#C8102E] hover:bg-[#0B192C] rounded-md disabled:opacity-60"
                      >
                        <RefreshCw className={`w-3.5 h-3.5 ${bulkBusy ? 'animate-spin' : ''}`} />
                        <span>{t('সব সচল ফিড সিঙ্ক করুন', 'Sync All Active Feeds')}</span>
                      </button>
                      <button
                        type="button"
                        disabled={bulkBusy}
                        onClick={async () => {
                          setBulkBusy(true);
                          try {
                            const res = await fetch('/api/admin/images/check', { method: 'POST', headers: authHeaders() });
                            const j = await res.json();
                            notify(`Image check complete: ${j.checked} checked, ${j.healthy} healthy, ${j.broken} broken flagged`);
                            onPublicDataChanged();
                            void loadTab();
                          } finally {
                            setBulkBusy(false);
                          }
                        }}
                        className="px-3.5 py-2 text-xs font-semibold border border-slate-300 dark:border-slate-700 rounded-md hover:border-[#C8102E]"
                      >
                        {t('ভাঙা ছবি যাচাই করুন', 'Check Broken Images')}
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                    {[
                      { label: t('মোট সংবাদমাধ্যম', 'Total Publishers'), val: num(coverageReport.summary.totalPublishers) },
                      { label: t('সচল ফিড', 'Healthy Feeds'), val: num(coverageReport.summary.healthyCount) },
                      { label: t('ত্রুটিপূর্ণ / ধীর', 'Failed / Degraded'), val: num(coverageReport.summary.failedCount) },
                      { label: t('পুনঃঅনুমোদন প্রয়োজন', 'Requires Reauth'), val: num(coverageReport.summary.reauthCount) },
                      { label: t('মোট সংগৃহীত', 'Total Collected'), val: num(coverageReport.summary.totalArticles) },
                      { label: t('মূল ছবির হার', 'Original Image Rate'), val: `${coverageReport.summary.imageAvailabilityRate}%` },
                    ].map((s) => (
                      <div key={s.label} className="p-3 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded">
                        <div className="text-[11px] text-slate-500">{s.label}</div>
                        <div className="text-lg font-bold font-mono-tabular">{s.val}</div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Publisher Logo Carousel Management & Live Preview */}
              <div className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-sm font-bold">Animated Publisher Logo Carousel Settings & Live Preview</h2>
                    <p className="text-xs text-slate-500">Controls the homepage carousel ("বাংলাদেশের সংবাদমাধ্যম, এখন এক প্ল্যাটফর্মে")</p>
                  </div>
                  {canAccess('*') && (
                    <button
                      type="button"
                      onClick={async () => {
                        const res = await fetch('/api/admin/settings', {
                          method: 'PUT',
                          headers: authHeaders(),
                          body: JSON.stringify({ settings: sliderSettings }),
                        });
                        if (res.ok) {
                          notify('Logo carousel settings saved');
                          onPublicDataChanged();
                        }
                      }}
                      className="px-3.5 py-2 text-xs font-semibold text-white bg-[#0B192C] hover:bg-[#C8102E] rounded"
                    >
                      Save Carousel Settings
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                  <label className="flex items-center gap-2 p-3 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded">
                    <input
                      type="checkbox"
                      checked={sliderSettings.logo_slider_enabled !== 'false'}
                      onChange={(e) => setSliderSettings({ ...sliderSettings, logo_slider_enabled: e.target.checked ? 'true' : 'false' })}
                    />
                    <span className="font-semibold">Enable Homepage Logo Slider</span>
                  </label>
                  <label className="flex items-center gap-2 p-3 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded">
                    <input
                      type="checkbox"
                      checked={sliderSettings.logo_slider_pause_hover !== 'false'}
                      onChange={(e) => setSliderSettings({ ...sliderSettings, logo_slider_pause_hover: e.target.checked ? 'true' : 'false' })}
                    />
                    <span className="font-semibold">Pause Animation on Hover</span>
                  </label>
                  <div className="flex items-center gap-2 p-2.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded">
                    <label htmlFor="slider-speed-input" className="font-semibold whitespace-nowrap">Loop Speed (s):</label>
                    <input
                      id="slider-speed-input"
                      type="number"
                      min={15}
                      max={90}
                      value={sliderSettings.logo_slider_speed}
                      onChange={(e) => setSliderSettings({ ...sliderSettings, logo_slider_speed: e.target.value })}
                      className="w-20 px-2 py-1 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded"
                    />
                  </div>
                  <div className="flex items-center gap-2 p-2.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded">
                    <label htmlFor="global-rss-interval" className="font-semibold whitespace-nowrap">Global RSS Poll:</label>
                    <select
                      id="global-rss-interval"
                      value={sliderSettings.rss_global_interval_override}
                      onChange={(e) => setSliderSettings({ ...sliderSettings, rss_global_interval_override: e.target.value })}
                      className="flex-1 px-2 py-1 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded"
                    >
                      <option value="0">Per Publisher</option>
                      <option value="2">Every 2m</option>
                      <option value="5">Every 5m</option>
                      <option value="10">Every 10m</option>
                      <option value="15">Every 15m</option>
                    </select>
                  </div>
                </div>

                <PublisherLogoSlider publishers={publishers} settings={sliderSettings} previewMode />
              </div>

              {/* Add Approved Publisher Form */}
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const res = await fetch('/api/admin/publishers', {
                    method: 'POST',
                    headers: authHeaders(),
                    body: JSON.stringify(newPub),
                  });
                  const j = await res.json();
                  if (res.ok) {
                    notify('Publisher RSS source added');
                    setNewPub({
                      name: '',
                      name_bn: '',
                      website_url: '',
                      feed_url: '',
                      publisher_type: 'online_portal',
                      logo_url: '',
                      image_permission: 'og_permitted',
                      language: 'bn',
                      poll_interval_minutes: 5,
                    });
                    onPublicDataChanged();
                    void loadTab();
                  } else {
                    notify(j.error || 'Failed to add publisher');
                  }
                }}
                className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg space-y-3"
              >
                <h2 className="text-sm font-bold">Add Approved News Publisher (RSS / API / Logo)</h2>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <input
                    required
                    placeholder="Publisher Name (EN)"
                    value={newPub.name}
                    onChange={(e) => setNewPub({ ...newPub, name: e.target.value })}
                    className="px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded"
                  />
                  <input
                    required
                    placeholder="প্রকাশকের নাম (BN)"
                    value={newPub.name_bn}
                    onChange={(e) => setNewPub({ ...newPub, name_bn: e.target.value })}
                    className="px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded"
                  />
                  <select
                    value={newPub.publisher_type}
                    onChange={(e) => setNewPub({ ...newPub, publisher_type: e.target.value })}
                    className="px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded"
                  >
                    {PUBLISHER_TYPES.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.nameEn} ({t.nameBn})
                      </option>
                    ))}
                  </select>
                  <input
                    required
                    type="url"
                    placeholder="Website URL (https://...)"
                    value={newPub.website_url}
                    onChange={(e) => setNewPub({ ...newPub, website_url: e.target.value })}
                    className="px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded"
                  />
                  <input
                    required
                    type="url"
                    placeholder="RSS/Atom Feed URL (https://...)"
                    value={newPub.feed_url}
                    onChange={(e) => setNewPub({ ...newPub, feed_url: e.target.value })}
                    className="px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded"
                  />
                  <input
                    type="text"
                    placeholder="Official Logo URL or /logos/... (optional)"
                    value={newPub.logo_url}
                    onChange={(e) => setNewPub({ ...newPub, logo_url: e.target.value })}
                    className="px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded"
                  />
                  <select
                    value={newPub.image_permission}
                    onChange={(e) => setNewPub({ ...newPub, image_permission: e.target.value })}
                    className="px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded"
                  >
                    <option value="og_permitted">OG + RSS Images Permitted</option>
                    <option value="rss_only">RSS Feed Images Only</option>
                    <option value="headline_only">Headline Link Only (No Images)</option>
                  </select>
                  <select
                    value={newPub.poll_interval_minutes}
                    onChange={(e) => setNewPub({ ...newPub, poll_interval_minutes: Number(e.target.value) })}
                    className="px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded"
                  >
                    <option value={1}>Every 1 min</option>
                    <option value={2}>Every 2 min</option>
                    <option value={5}>Every 5 min</option>
                    <option value={10}>Every 10 min</option>
                  </select>
                  <button
                    type="submit"
                    className="inline-flex items-center justify-center gap-1 px-4 py-2 text-xs font-semibold text-white bg-[#C8102E] rounded"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Source</span>
                  </button>
                </div>
              </form>

              {/* Inline Publisher Logo & Feed Editor */}
              {editingPub && (
                <div className="p-5 bg-white dark:bg-slate-900 border border-[#C8102E]/40 rounded-lg space-y-3">
                  <h3 className="text-sm font-bold">
                    Edit Publisher Logo, Feed & Permissions: {editingPub.name_bn} ({editingPub.name})
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                    <div>
                      <label className="block font-semibold mb-1">Logo Image URL or /logos/ path</label>
                      <input
                        type="text"
                        placeholder="/logos/prothom-alo.svg or https://..."
                        value={editingPub.logo_url || ''}
                        onChange={(e) => setEditingPub({ ...editingPub, logo_url: e.target.value })}
                        className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold mb-1">Carousel Display Order</label>
                      <input
                        type="number"
                        min={1}
                        value={editingPub.logo_display_order ?? 10}
                        onChange={(e) => setEditingPub({ ...editingPub, logo_display_order: Number(e.target.value) })}
                        className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold mb-1">Image Permission</label>
                      <select
                        value={editingPub.image_permission || 'og_permitted'}
                        onChange={(e) => setEditingPub({ ...editingPub, image_permission: e.target.value })}
                        className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded"
                      >
                        <option value="og_permitted">OG + RSS Images Permitted</option>
                        <option value="rss_only">RSS Feed Images Only</option>
                        <option value="headline_only">Headline Only</option>
                      </select>
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block font-semibold mb-1">Feed URL</label>
                      <input
                        type="url"
                        value={editingPub.feed_url || ''}
                        onChange={(e) => setEditingPub({ ...editingPub, feed_url: e.target.value })}
                        className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded"
                      />
                    </div>
                    <div className="flex items-end gap-2">
                      <label className="inline-flex items-center gap-2 pb-2">
                        <input
                          type="checkbox"
                          checked={editingPub.logo_visible !== 0}
                          onChange={(e) => setEditingPub({ ...editingPub, logo_visible: e.target.checked ? 1 : 0 })}
                        />
                        <span className="font-semibold">Visible in Carousel</span>
                      </label>
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={async () => {
                        const res = await fetch(`/api/admin/publishers/${editingPub.id}`, {
                          method: 'PATCH',
                          headers: authHeaders(),
                          body: JSON.stringify({
                            logo_url: editingPub.logo_url || null,
                            logo_display_order: editingPub.logo_display_order,
                            logo_visible: editingPub.logo_visible !== 0,
                            image_permission: editingPub.image_permission,
                            feed_url: editingPub.feed_url,
                          }),
                        });
                        if (res.ok) {
                          notify('Publisher updated');
                          setEditingPub(null);
                          onPublicDataChanged();
                          void loadTab();
                        } else {
                          const j = await res.json();
                          notify(j.error || 'Update failed');
                        }
                      }}
                      className="px-4 py-2 text-xs font-semibold text-white bg-[#C8102E] rounded"
                    >
                      Save Publisher
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingPub(null)}
                      className="px-4 py-2 text-xs border border-slate-300 dark:border-slate-700 rounded"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}

              {/* Collection Schedule & Top-10 Priority Filter Bar */}
              <div className="p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg flex flex-wrap items-center justify-between gap-4 text-xs">
                <div>
                  <span className="text-slate-500 dark:text-slate-400 mr-2">
                    {t('সর্বশেষ নিউজ সংগ্রহ (প্ল্যাটফর্ম জুড়ে):', 'Last News Collected (Platform-Wide):')}
                  </span>
                  <strong className="font-mono-tabular text-slate-900 dark:text-white">
                    {lastCollectedAt ? formatTime(lastCollectedAt, 'full') : '—'}
                  </strong>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setPriorityFilterOnly((v) => !v)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded font-semibold ${
                      priorityFilterOnly
                        ? 'bg-amber-500 text-white'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    <Star className="w-3.5 h-3.5" />
                    <span>
                      {priorityFilterOnly
                        ? t('Top-10 প্রাইওরিটি দেখানো হচ্ছে', 'Showing Priority Top 10')
                        : t(`প্রাইওরিটি Top-10 (${num(publishers.filter((p) => Number(p.is_priority) === 1).length)})`, `Filter Priority Top-10 (${publishers.filter((p) => Number(p.is_priority) === 1).length})`)}
                    </span>
                  </button>
                  <div>
                    <span className="text-slate-500 dark:text-slate-400 mr-2">
                      {t('সর্বশেষ সফল সিঙ্ক:', 'Last Successful Sync:')}
                    </span>
                    <strong className="font-mono-tabular text-emerald-700 dark:text-emerald-400">
                      {lastSyncAt ? formatTime(lastSyncAt, 'full') : '—'}
                    </strong>
                  </div>
                </div>
              </div>

              {/* Publishers Directory Table with Connection & Collection Timestamps */}
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400">
                    <tr>
                      <th className="p-3"># / Priority</th>
                      <th className="p-3">{t('প্ল্যাটফর্ম ও লোগো', 'Platform & Logo')}</th>
                      <th className="p-3">{t('কানেক্টের সময়', 'Connected At')}</th>
                      <th className="p-3">{t('সর্বশেষ সিঙ্ক / বিরতি', 'Last Sync / Poll')}</th>
                      <th className="p-3">{t('লাস্ট নিউজ সংগ্রহ', 'Last News Collected')}</th>
                      <th className="p-3">{t('ছবি / অবস্থা', 'Images / Health')}</th>
                      <th className="p-3 text-right">{t('নিউজ', 'Articles')}</th>
                      <th className="p-3 text-right">{t('কার্যক্রম', 'Actions')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {publishers
                      .filter((p) => !priorityFilterOnly || Number(p.is_priority) === 1)
                      .map((p) => (
                      <tr key={p.id}>
                        <td className="p-3 font-mono-tabular text-slate-500 whitespace-nowrap">
                          <div>#{p.logo_display_order ?? 100}</div>
                          <button
                            type="button"
                            onClick={async () => {
                              await fetch(`/api/admin/publishers/${p.id}`, {
                                method: 'PATCH',
                                headers: authHeaders(),
                                body: JSON.stringify({ is_priority: Number(p.is_priority) !== 1 }),
                              });
                              onPublicDataChanged();
                              void loadTab();
                            }}
                            title="Toggle Priority Top 10"
                            className={`mt-1 inline-flex items-center gap-0.5 text-[10px] font-bold px-1.5 py-0.5 rounded ${
                              Number(p.is_priority) === 1
                                ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                                : 'bg-slate-100 text-slate-500 dark:bg-slate-800'
                            }`}
                          >
                            <Star className="w-2.5 h-2.5" />
                            <span>{Number(p.is_priority) === 1 ? 'Top 10' : 'Standard'}</span>
                          </button>
                        </td>
                        <td className="p-3">
                          <div className="flex items-center gap-2.5">
                            <div className="w-8 h-8 rounded border border-slate-200 bg-white flex items-center justify-center shrink-0 overflow-hidden p-0.5">
                              {p.logo_url ? (
                                <img src={p.logo_url} alt={p.name} className="w-full h-full object-contain" />
                              ) : (
                                <span className="text-[10px] font-bold text-[#0B192C]">{p.logo_text}</span>
                              )}
                            </div>
                            <div className="min-w-0">
                              <div className="font-bold">
                                {p.name_bn} ({p.name}){' '}
                                {p.logo_visible === 0 && <span className="text-[10px] text-slate-400">[Hidden]</span>}
                              </div>
                              <div className="text-[11px] text-slate-500 truncate max-w-[220px]">{p.feed_url}</div>
                            </div>
                          </div>
                        </td>
                        <td className="p-3 font-mono-tabular whitespace-nowrap text-slate-600 dark:text-slate-400">
                          {p.created_at ? formatTime(p.created_at, 'short') : '—'}
                        </td>
                        <td className="p-3 whitespace-nowrap">
                          <div className="font-mono-tabular">
                            {p.last_fetched_at ? formatTime(p.last_fetched_at, 'short') : '—'}
                          </div>
                          <div className="text-[10px] text-slate-500">
                            {t(`প্রতি ${num(p.poll_interval_minutes ?? 5)} মি.`, `Every ${p.poll_interval_minutes ?? 5}m`)}
                          </div>
                        </td>
                        <td className="p-3 font-mono-tabular whitespace-nowrap font-semibold text-slate-800 dark:text-slate-200">
                          {p.latest_article_at
                            ? formatTime(p.latest_article_at, 'full')
                            : p.last_success_at
                              ? formatTime(p.last_success_at, 'full')
                              : '—'}
                        </td>
                        <td className="p-3">
                          <div className="font-mono-tabular">
                            {num(p.image_articles_count ?? 0)} / {num(p.published_articles_count ?? 0)}
                          </div>
                          <span
                            className={
                              p.connection_health === 'healthy'
                                ? 'text-emerald-600 font-semibold'
                                : p.connection_health === 'requires_reauth'
                                  ? 'text-rose-600 font-semibold'
                                  : 'text-amber-600 font-semibold'
                            }
                          >
                            {p.connection_health}
                          </span>
                          {p.last_error && (
                            <div className="text-[10px] text-slate-500 truncate max-w-[140px]" title={p.last_error}>
                              {p.last_error}
                            </div>
                          )}
                        </td>
                        <td className="p-3 text-right font-mono-tabular">{num(p.published_articles_count ?? p.total_collected)}</td>
                        <td className="p-3 text-right whitespace-nowrap space-x-1.5">
                          <button
                            type="button"
                            disabled={collectingPubId === p.id}
                            onClick={() => void triggerCollect(p.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 bg-[#0B192C] text-white rounded"
                          >
                            <RefreshCw className={`w-3 h-3 ${collectingPubId === p.id ? 'animate-spin' : ''}`} />
                            <span>{t('সিঙ্ক', 'Sync')}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingPub(p)}
                            className="px-2.5 py-1 border border-slate-300 dark:border-slate-700 rounded"
                          >
                            {t('সম্পাদনা', 'Edit')}
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              await fetch(`/api/admin/publishers/${p.id}`, {
                                method: 'PATCH',
                                headers: authHeaders(),
                                body: JSON.stringify({ is_active: !p.is_active }),
                              });
                              onPublicDataChanged();
                              void loadTab();
                            }}
                            className="px-2.5 py-1 border border-slate-300 dark:border-slate-700 rounded"
                          >
                            {p.is_active ? t('বিরতি', 'Pause') : t('চালু', 'Enable')}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Feed Logs & Errors */}
              <div className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg">
                <h3 className="text-sm font-bold mb-3">
                  {t('কখন কখন নিউজ সংগ্রহ হয়েছে — বিস্তারিত লগ', 'Chronological Collection & Sync History Logs')}
                </h3>
                {pubLogs.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    {t('লাইভ সংগ্রহ শুরু করতে "Sync All Active Feeds"-এ ক্লিক করুন।', 'Click "Sync All Active Feeds" to trigger live collection across all publishers.')}
                  </p>
                ) : (
                  <div className="space-y-2 text-xs max-h-96 overflow-y-auto">
                    {pubLogs.slice(0, 50).map((log) => (
                      <div key={log.id} className="flex items-center justify-between py-1.5 border-b border-slate-100 dark:border-slate-800">
                        <div>
                          <span className="font-semibold mr-2">{log.publisher_name}</span>
                          <span className={log.status === 'success' ? 'text-emerald-600' : 'text-rose-600'}>[{log.status}]</span>{' '}
                          <span className="text-slate-600 dark:text-slate-400">{log.message}</span>
                        </div>
                        <span className="font-mono-tabular text-slate-400 shrink-0 ml-2">{formatTime(log.created_at, 'full')}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 4: VISITOR ANALYTICS & BANGLADESH MAP */}
          {tab === 'analytics' && analyticsData && (
            <div className="space-y-6">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-bold">Real-Time & Aggregated Visitor Intelligence</h2>
                {canAccess('analytics:export') && (
                  <button
                    type="button"
                    onClick={() => void handleDownloadCsv()}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0B192C] hover:bg-[#C8102E] rounded-md"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download CSV Report</span>
                  </button>
                )}
              </div>

              <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
                {[
                  { label: 'Total Recorded Events', val: analyticsData.summary.totalEvents },
                  { label: 'Unique Sessions', val: analyticsData.summary.uniqueSessions },
                  { label: 'Pages / Session', val: analyticsData.summary.pagesPerSession },
                  { label: 'Avg Duration (sec)', val: analyticsData.summary.avgDurationSeconds },
                  { label: 'Avg Scroll Depth (%)', val: analyticsData.summary.avgScrollDepth },
                ].map((m) => (
                  <div key={m.label} className="p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg">
                    <div className="text-xs text-slate-500 mb-1">{m.label}</div>
                    <div className="text-xl font-bold font-mono-tabular">{m.val}</div>
                  </div>
                ))}
              </div>

              <div className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg">
                <h3 className="text-sm font-bold mb-4">Bangladesh Division Distribution Map (Anonymized IP / Article Geography)</h3>
                <BangladeshMapSvg divisionCounts={analyticsData.byDivision} />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg">
                  <h3 className="text-sm font-bold mb-3">Visitors by Device</h3>
                  {analyticsData.byDevice.length === 0 ? (
                    <p className="text-xs text-slate-500">No device events recorded yet.</p>
                  ) : (
                    <div className="space-y-2 text-xs">
                      {analyticsData.byDevice.map((d) => (
                        <div key={d.label} className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                          <span className="capitalize font-medium">{d.label}</span>
                          <span className="font-mono-tabular">{d.count}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg">
                  <h3 className="text-sm font-bold mb-3">Traffic Sources (Referrers)</h3>
                  {analyticsData.byReferrer.length === 0 ? (
                    <p className="text-xs text-slate-500">No referrer events recorded yet.</p>
                  ) : (
                    <div className="space-y-2 text-xs">
                      {analyticsData.byReferrer.map((r) => (
                        <div key={r.label} className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                          <span className="font-medium">{r.label}</span>
                          <span className="font-mono-tabular">{r.count}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* TAB 5: ADVERTISEMENTS, INQUIRIES, MULTI-SIZE IMAGE UPLOAD & ANIMATION CONTROL */}
          {tab === 'ads' && adsData && (
            <div className="space-y-6">
              {/* 1. Ad Inquiry Email & External Google Form Configuration */}
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const res = await fetch('/api/admin/settings', {
                    method: 'PUT',
                    headers: authHeaders(),
                    body: JSON.stringify({
                      settings: {
                        ad_notify_email: adConfigForm.ad_notify_email.trim(),
                        ad_google_form_url: adConfigForm.ad_google_form_url.trim(),
                      },
                    }),
                  });
                  if (res.ok) {
                    notify(t('বিজ্ঞাপন নোটিফিকেশন ইমেইল ও গুগল ফর্ম সেটিংস সংরক্ষিত হয়েছে', 'Ad notification email & Google Form settings saved'));
                    onPublicDataChanged();
                    void loadTab();
                  } else {
                    const j = await res.json();
                    notify(j.error || 'Failed to save ad settings');
                  }
                }}
                className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Mail className="w-4 h-4 text-[#C8102E]" aria-hidden="true" />
                    <h2 className="text-sm font-bold">
                      {t('বিজ্ঞাপন ফর্ম ও ইমেইল কনফিগারেশন (সুপার অ্যাডমিন)', 'Ad Form & Email Notification Setup (Super Admin)')}
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => navigateTo('/advertise')}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#C8102E] hover:underline"
                  >
                    <span>{t('পাবলিক বিজ্ঞাপন ফর্ম দেখুন', 'View Public Ad Form')}</span>
                    <ExternalLink className="w-3 h-3" />
                  </button>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 items-end">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                      {t('আবেদন রিসিভার ইমেইল', 'Ad Inquiry Receiver Email')}
                    </label>
                    <input
                      type="email"
                      required
                      value={adConfigForm.ad_notify_email}
                      onChange={(e) => setAdConfigForm({ ...adConfigForm, ad_notify_email: e.target.value })}
                      placeholder="modernclothstore1983@gmail.com"
                      className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                      {t('গুগল ফর্ম URL (ঐচ্ছিক এমবেড)', 'Optional External Google Form URL')}
                    </label>
                    <input
                      type="url"
                      value={adConfigForm.ad_google_form_url}
                      onChange={(e) => setAdConfigForm({ ...adConfigForm, ad_google_form_url: e.target.value })}
                      placeholder="https://docs.google.com/forms/d/e/..."
                      className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded"
                    />
                  </div>
                  <button
                    type="submit"
                    className="px-4 py-2 text-xs font-semibold text-white bg-[#0B192C] hover:bg-[#C8102E] rounded transition-colors"
                  >
                    {t('ইমেইল ও ফর্ম সেটিংস সেভ করুন', 'Save Email & Form Config')}
                  </button>
                </div>
              </form>

              {/* 2. Incoming Ad Booking Inquiries */}
              <div className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-sm font-bold flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-[#C8102E]" aria-hidden="true" />
                    <span>
                      {t('প্রাপ্ত বিজ্ঞাপন আবেদনসমূহ (গুগল ফর্ম ইনবক্স)', 'Incoming Advertisement Requests (Booking Inbox)')} ({num(adsData.inquiries?.length || 0)})
                    </span>
                  </h2>
                </div>
                {!adsData.inquiries || adsData.inquiries.length === 0 ? (
                  <p className="text-xs text-slate-500 py-3">
                    {t('এখনো কোনো বিজ্ঞাপন আবেদন জমা পড়েনি।', 'No advertisement requests submitted yet.')}
                  </p>
                ) : (
                  <div className="space-y-2.5 max-h-80 overflow-y-auto">
                    {adsData.inquiries.map((inq) => (
                      <div
                        key={inq.id}
                        className="p-3.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 flex flex-col lg:flex-row lg:items-center justify-between gap-3 text-xs"
                      >
                        <div className="space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-bold text-slate-900 dark:text-white">{inq.company_name}</span>
                            <span className="font-mono text-[11px] px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-800">
                              {inq.preferred_size}
                            </span>
                            <span className="text-slate-500">· {inq.placement_id}</span>
                            <span
                              className={`px-1.5 py-0.5 rounded font-semibold ${
                                inq.status === 'converted'
                                  ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                                  : inq.status === 'approved'
                                    ? 'bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300'
                                    : 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                              }`}
                            >
                              {inq.status}
                            </span>
                            <span className="text-[11px] text-slate-500">
                              {inq.email_notified ? t('ইমেইল প্রেরিত', 'Email Sent') : t('ড্যাশবোর্ডে সংরক্ষিত', 'Saved in Inbox')}
                            </span>
                          </div>
                          <div className="text-slate-600 dark:text-slate-400">
                            {inq.contact_name} ({inq.contact_email}) {inq.phone ? `· ${inq.phone}` : ''} · {num(inq.duration_days)} {t('দিন', 'days')} · {num(inq.budget_bdt)} BDT
                          </div>
                          <p className="text-slate-700 dark:text-slate-300">{inq.message}</p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              const matchingPreset = AD_SIZE_PRESETS.find((p) => p.id === inq.preferred_size);
                              setEditingAdId(null);
                              setUploadSizePreset(matchingPreset ? matchingPreset.id : '970x250');
                              if (matchingPreset) setUploadDevice(matchingPreset.device);
                              setNewAd({
                                title: `${inq.company_name} Campaign`,
                                company_name: inq.company_name,
                                contact_email: inq.contact_email,
                                placement_id: inq.placement_id || 'homepage_hero_ad',
                                headline_bn: inq.headline || inq.message.slice(0, 90),
                                headline_en: inq.headline || `${inq.company_name} Sponsored Campaign`,
                                cta_label_bn: 'বিস্তারিত দেখুন',
                                cta_label_en: 'Learn More',
                                target_url: inq.website_url || '/advertise',
                                budget_bdt: inq.budget_bdt || 25000,
                                is_sponsored_content: false,
                                animation_style: 'fade_slide',
                                slide_interval_ms: 4500,
                                creatives: [],
                              });
                              notify(t(`"${inq.company_name}"-এর তথ্য এড বিল্ডারে লোড করা হয়েছে। এখন ছবি আপলোড করে চালু করুন।`, `Loaded "${inq.company_name}" into Ad Setup Builder.`));
                            }}
                            className="px-3 py-1.5 font-semibold text-white bg-[#0B192C] hover:bg-[#C8102E] rounded"
                          >
                            {t('এড সেটআপে লোড করুন', 'Load into Ad Setup')}
                          </button>
                          <select
                            aria-label={t('আবেদনের অবস্থা', 'Inquiry status')}
                            value={inq.status}
                            onChange={async (e) => {
                              await fetch(`/api/admin/ads/inquiries/${inq.id}`, {
                                method: 'PATCH',
                                headers: authHeaders(),
                                body: JSON.stringify({ status: e.target.value }),
                              });
                              void loadTab();
                            }}
                            className="px-2 py-1.5 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded"
                          >
                            <option value="pending">Pending</option>
                            <option value="approved">Approved</option>
                            <option value="converted">Converted</option>
                            <option value="archived">Archived</option>
                          </select>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* 3. Super Admin Animated Ad Builder + Multi-Size Image Uploader + Live Preview */}
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const endpoint = editingAdId
                    ? `/api/admin/ads/campaigns/${editingAdId}`
                    : '/api/admin/ads/campaigns';
                  const method = editingAdId ? 'PUT' : 'POST';
                  const res = await fetch(endpoint, {
                    method,
                    headers: authHeaders(),
                    body: JSON.stringify(newAd),
                  });
                  const j = await res.json();
                  if (res.ok) {
                    notify(
                      editingAdId
                        ? t('বিজ্ঞাপন ক্যাম্পেইন আপডেট হয়েছে', 'Advertisement campaign updated')
                        : t('নতুন অ্যানিমেটেড বিজ্ঞাপন ক্যাম্পেইন চালু হয়েছে', 'Animated advertisement campaign launched')
                    );
                    setEditingAdId(null);
                    setNewAd({
                      title: '',
                      company_name: '',
                      contact_email: '',
                      placement_id: 'homepage_hero_ad',
                      headline_bn: '',
                      headline_en: '',
                      cta_label_bn: 'বিস্তারিত দেখুন',
                      cta_label_en: 'Learn More',
                      target_url: '/advertise',
                      budget_bdt: 25000,
                      is_sponsored_content: false,
                      animation_style: 'fade_slide',
                      slide_interval_ms: 4500,
                      creatives: [],
                    });
                    onPublicDataChanged();
                    void loadTab();
                  } else {
                    notify(j.error || 'Failed to save campaign');
                  }
                }}
                className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
                  <h2 className="text-sm font-bold flex items-center gap-2">
                    <ImagePlus className="w-4 h-4 text-[#C8102E]" aria-hidden="true" />
                    <span>
                      {editingAdId
                        ? t('বিজ্ঞাপন ক্যাম্পেইন সম্পাদনা ও ছবি আপডেট', 'Edit Ad Campaign & Animated Creatives')
                        : t('নতুন অ্যানিমেটেড বিজ্ঞাপন সেটআপ ও মাল্টি-সাইজ ছবি আপলোড', 'Create Animated Ad & Multi-Size Creative Uploader')}
                    </span>
                  </h2>
                  {editingAdId && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingAdId(null);
                        setNewAd({
                          title: '',
                          company_name: '',
                          contact_email: '',
                          placement_id: 'homepage_hero_ad',
                          headline_bn: '',
                          headline_en: '',
                          cta_label_bn: 'বিস্তারিত দেখুন',
                          cta_label_en: 'Learn More',
                          target_url: '/advertise',
                          budget_bdt: 25000,
                          is_sponsored_content: false,
                          animation_style: 'fade_slide',
                          slide_interval_ms: 4500,
                          creatives: [],
                        });
                      }}
                      className="px-3 py-1 text-xs border border-slate-300 dark:border-slate-700 rounded"
                    >
                      {t('সম্পাদনা বাতিল', 'Cancel Edit')}
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                  <input
                    required
                    placeholder={t('ক্যাম্পেইনের নাম', 'Campaign Title')}
                    value={newAd.title}
                    onChange={(e) => setNewAd({ ...newAd, title: e.target.value })}
                    className="px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded"
                  />
                  <input
                    required
                    placeholder={t('বিজ্ঞাপনদাতা কোম্পানির নাম', 'Advertiser Company Name')}
                    value={newAd.company_name}
                    onChange={(e) => setNewAd({ ...newAd, company_name: e.target.value })}
                    className="px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded"
                  />
                  <select
                    value={newAd.placement_id}
                    onChange={(e) => setNewAd({ ...newAd, placement_id: e.target.value })}
                    className="px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded"
                  >
                    {adsData.placements.map((pl) => (
                      <option key={pl.id} value={pl.id}>
                        {pl.name} ({pl.size})
                      </option>
                    ))}
                  </select>

                  <input
                    required
                    placeholder={t('বিজ্ঞাপনের বাংলা শিরোনাম', 'Bengali Ad Headline')}
                    value={newAd.headline_bn}
                    onChange={(e) => setNewAd({ ...newAd, headline_bn: e.target.value })}
                    className="px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded"
                  />
                  <input
                    placeholder={t('ইংরেজি শিরোনাম (ঐচ্ছিক)', 'English Ad Headline (Optional)')}
                    value={newAd.headline_en}
                    onChange={(e) => setNewAd({ ...newAd, headline_en: e.target.value })}
                    className="px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded"
                  />
                  <input
                    required
                    placeholder={t('টার্গেট লিংক (/advertise বা https://...)', 'Target URL (/advertise or https://...)')}
                    value={newAd.target_url}
                    onChange={(e) => setNewAd({ ...newAd, target_url: e.target.value })}
                    className="px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded"
                  />

                  <input
                    placeholder={t('বাটন টেক্সট (বাংলা)', 'CTA Button Label (BN)')}
                    value={newAd.cta_label_bn}
                    onChange={(e) => setNewAd({ ...newAd, cta_label_bn: e.target.value })}
                    className="px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded"
                  />
                  <input
                    placeholder={t('বাটন টেক্সট (ইংরেজি)', 'CTA Button Label (EN)')}
                    value={newAd.cta_label_en}
                    onChange={(e) => setNewAd({ ...newAd, cta_label_en: e.target.value })}
                    className="px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded"
                  />
                  <input
                    type="number"
                    min={0}
                    placeholder={t('বাজেট (BDT)', 'Budget (BDT)')}
                    value={newAd.budget_bdt}
                    onChange={(e) => setNewAd({ ...newAd, budget_bdt: Number(e.target.value) })}
                    className="px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded"
                  />

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                      {t('অ্যানিমেশন স্টাইল', 'Animation Style')}
                    </label>
                    <select
                      value={newAd.animation_style}
                      onChange={(e) => setNewAd({ ...newAd, animation_style: e.target.value as AdAnimationStyle })}
                      className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded"
                    >
                      {AD_ANIMATION_OPTIONS.map((opt) => (
                        <option key={opt.id} value={opt.id}>
                          {lang === 'en' ? opt.labelEn : opt.labelBn}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                      {t('স্লাইড পরিবর্তনের গতি (মিলিসেকেন্ড)', 'Slide Rotation Interval (ms)')}
                    </label>
                    <input
                      type="number"
                      min={1500}
                      max={20000}
                      step={500}
                      value={newAd.slide_interval_ms}
                      onChange={(e) => setNewAd({ ...newAd, slide_interval_ms: Number(e.target.value) })}
                      className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded"
                    />
                  </div>
                  <div className="flex items-end pb-2">
                    <label className="inline-flex items-center gap-2 text-xs">
                      <input
                        type="checkbox"
                        checked={newAd.is_sponsored_content}
                        onChange={(e) => setNewAd({ ...newAd, is_sponsored_content: e.target.checked })}
                      />
                      <span>{t('স্পন্সরড কনটেন্ট হিসেবে চিহ্নিত করুন', 'Mark as Sponsored Content')}</span>
                    </label>
                  </div>
                </div>

                {/* Multi-Size Image Upload Box */}
                <div className="p-4 rounded-lg bg-slate-50 dark:bg-slate-950 border border-dashed border-slate-300 dark:border-slate-700 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-xs font-bold text-slate-800 dark:text-slate-200">
                      {t('সাইজ অনুযায়ী মাল্টিপল বিজ্ঞাপনের ছবি আপলোড (স্লাইড ও অ্যানিমেশনের জন্য)', 'Upload Multiple Size-Matched Ad Images (Slideshow & Animation)')}
                    </div>
                    <span className="text-[11px] text-slate-500">PNG / JPG / WEBP / GIF / AVIF · Max 5 MB</span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5 text-xs items-end">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                        {t('ছবির সাইজ প্রিসেট', 'Image Size Preset')}
                      </label>
                      <select
                        value={uploadSizePreset}
                        onChange={(e) => {
                          const nextId = e.target.value;
                          setUploadSizePreset(nextId);
                          const preset = AD_SIZE_PRESETS.find((p) => p.id === nextId);
                          if (preset) setUploadDevice(preset.device);
                        }}
                        className="w-full px-2.5 py-2 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded"
                      >
                        {AD_SIZE_PRESETS.map((p) => (
                          <option key={p.id} value={p.id}>
                            {lang === 'en' ? p.labelEn : p.labelBn}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                        {t('ডিভাইস টার্গেট', 'Target Device')}
                      </label>
                      <select
                        value={uploadDevice}
                        onChange={(e) => setUploadDevice(e.target.value as AdDeviceTarget)}
                        className="w-full px-2.5 py-2 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded"
                      >
                        <option value="all">{t('সকল ডিভাইস (All)', 'All Devices')}</option>
                        <option value="desktop">{t('ডেস্কটপ (Desktop)', 'Desktop')}</option>
                        <option value="tablet">{t('ট্যাবলেট (Tablet)', 'Tablet')}</option>
                        <option value="mobile">{t('মোবাইল (Mobile)', 'Mobile')}</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                        {t('ছবির বিকল্প টেক্সট (Alt)', 'Alt Description (Optional)')}
                      </label>
                      <input
                        value={uploadAlt}
                        onChange={(e) => setUploadAlt(e.target.value)}
                        placeholder={t('যেমন: ঈদ স্পেশাল অফার', 'e.g. Summer Campaign Banner')}
                        className="w-full px-2.5 py-2 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded"
                      />
                    </div>
                    <label className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold text-white bg-[#0B192C] hover:bg-[#C8102E] rounded cursor-pointer transition-colors">
                      <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>
                        {uploadingAdImages
                          ? t('আপলোড হচ্ছে...', 'Uploading...')
                          : t('একাধিক ছবি নির্বাচন করুন', 'Select Multiple Images')}
                      </span>
                      <input
                        type="file"
                        multiple
                        accept="image/png,image/jpeg,image/webp,image/gif,image/avif"
                        className="sr-only"
                        disabled={uploadingAdImages}
                        onChange={async (e) => {
                          const files = Array.from(e.target.files || []);
                          e.target.value = '';
                          if (files.length === 0) return;
                          setUploadingAdImages(true);
                          try {
                            const preset = AD_SIZE_PRESETS.find((p) => p.id === uploadSizePreset);
                            const uploadedItems: AdCreativeItem[] = [];
                            for (const file of files) {
                              const dataUrl = await new Promise<string>((resolve, reject) => {
                                const reader = new FileReader();
                                reader.onload = () => resolve(String(reader.result || ''));
                                reader.onerror = () => reject(new Error('Failed to read image file'));
                                reader.readAsDataURL(file);
                              });
                              const dims = await new Promise<{ width: number; height: number }>((resolve) => {
                                const img = new Image();
                                img.onload = () => resolve({ width: img.naturalWidth || preset?.width || 728, height: img.naturalHeight || preset?.height || 90 });
                                img.onerror = () => resolve({ width: preset?.width || 728, height: preset?.height || 90 });
                                img.src = dataUrl;
                              });
                              const upRes = await fetch('/api/admin/ads/upload-image', {
                                method: 'POST',
                                headers: authHeaders(),
                                body: JSON.stringify({
                                  mimeType: file.type || 'image/png',
                                  dataBase64: dataUrl,
                                  sizePreset: uploadSizePreset,
                                  width: preset ? preset.width : dims.width,
                                  height: preset ? preset.height : dims.height,
                                  device: uploadDevice,
                                  alt: uploadAlt || file.name.replace(/\.[^.]+$/, ''),
                                }),
                              });
                              const upJson = await upRes.json();
                              if (!upRes.ok) {
                                notify(upJson.error || `Upload failed for ${file.name}`);
                              } else {
                                uploadedItems.push(upJson as AdCreativeItem);
                              }
                            }
                            if (uploadedItems.length > 0) {
                              setNewAd((prev) => ({
                                ...prev,
                                creatives: [...prev.creatives, ...uploadedItems],
                              }));
                              notify(t(`${num(uploadedItems.length)}টি ছবি সফলভাবে যুক্ত হয়েছে`, `${uploadedItems.length} creative image(s) uploaded`));
                            }
                          } finally {
                            setUploadingAdImages(false);
                          }
                        }}
                      />
                    </label>
                  </div>

                  {newAd.creatives.length > 0 && (
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
                      {newAd.creatives.map((cr, idx) => (
                        <div
                          key={cr.id}
                          className="relative rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 overflow-hidden"
                        >
                          <img src={cr.url} alt={cr.alt || `Creative ${idx + 1}`} className="w-full h-24 object-cover bg-slate-900" />
                          <div className="p-2 flex items-center justify-between gap-1 text-[11px]">
                            <span className="font-mono text-slate-600 dark:text-slate-300 truncate">
                              {cr.width}×{cr.height} · {cr.device}
                            </span>
                            <button
                              type="button"
                              aria-label="Remove creative"
                              onClick={() =>
                                setNewAd((prev) => ({
                                  ...prev,
                                  creatives: prev.creatives.filter((item) => item.id !== cr.id),
                                }))
                              }
                              className="text-rose-600 hover:text-rose-800 p-0.5"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Live Animated Preview */}
                {(newAd.headline_bn || newAd.creatives.length > 0) && (
                  <div className="space-y-2">
                    <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                      {t('লাইভ অ্যানিমেটেড প্রিভিউ', 'Live Animated Ad Preview')}
                    </div>
                    <AdSlotBanner
                      placementId={newAd.placement_id}
                      ads={[]}
                      previewCampaign={{
                        id: editingAdId || 'preview_campaign',
                        title: newAd.title || 'Preview Ad',
                        placement_id: newAd.placement_id,
                        target_url: newAd.target_url || '/advertise',
                        banner_image_url: newAd.creatives[0]?.url || null,
                        creatives: newAd.creatives,
                        animation_style: newAd.animation_style,
                        slide_interval_ms: newAd.slide_interval_ms,
                        headline_bn: newAd.headline_bn || 'আপনার বিজ্ঞাপন শিরোনাম এখানে দেখা যাবে',
                        headline_en: newAd.headline_en || 'Your animated ad headline preview',
                        cta_label_bn: newAd.cta_label_bn || 'বিস্তারিত দেখুন',
                        cta_label_en: newAd.cta_label_en || 'Learn More',
                        is_sponsored_content: newAd.is_sponsored_content ? 1 : 0,
                        company_name: newAd.company_name || 'Brand Preview',
                      }}
                    />
                  </div>
                )}

                <div className="flex justify-end pt-1">
                  <button
                    type="submit"
                    className="px-5 py-2.5 text-xs font-bold text-white bg-[#C8102E] hover:bg-[#0B192C] rounded transition-colors"
                  >
                    {editingAdId
                      ? t('পরিবর্তন সংরক্ষণ করুন', 'Update Campaign')
                      : t('অ্যানিমেটেড বিজ্ঞাপন চালু করুন', 'Launch Animated Campaign')}
                  </button>
                </div>
              </form>

              {/* 4. Campaigns Performance & Controls Table */}
              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800">
                    <tr>
                      <th className="p-3">{t('ক্যাম্পেইন ও ছবি', 'Campaign & Creatives')}</th>
                      <th className="p-3">{t('প্লেসমেন্ট ও অ্যানিমেশন', 'Placement & Animation')}</th>
                      <th className="p-3 text-right">{t('ইমপ্রেশন', 'Impressions')}</th>
                      <th className="p-3 text-right">{t('ক্লিক', 'Clicks')}</th>
                      <th className="p-3 text-right">CTR</th>
                      <th className="p-3 text-right">{t('বাজেট / আয়', 'Revenue (BDT)')}</th>
                      <th className="p-3 text-right">{t('নিয়ন্ত্রণ', 'Actions')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {adsData.campaigns.map((c) => {
                      const ctr = c.impressions > 0 ? ((c.clicks / c.impressions) * 100).toFixed(2) : '0.00';
                      return (
                        <tr key={c.id}>
                          <td className="p-3">
                            <div className="flex items-center gap-2.5">
                              {c.creatives?.[0]?.url && (
                                <img
                                  src={c.creatives[0].url}
                                  alt={c.title}
                                  className="w-12 h-8 object-cover rounded border border-slate-200 shrink-0"
                                />
                              )}
                              <div>
                                <div className="font-bold">{c.title}</div>
                                <div className="text-[11px] text-slate-500">
                                  {c.company_name} · {num(c.creatives?.length || 0)} {t('টি ছবি', 'creatives')}
                                </div>
                              </div>
                            </div>
                          </td>
                          <td className="p-3">
                            <div>{c.placement_name}</div>
                            <div className="text-[11px] font-mono text-slate-500">
                              {c.animation_style || 'fade_slide'} · {(c.slide_interval_ms || 4500) / 1000}s
                            </div>
                          </td>
                          <td className="p-3 text-right font-mono-tabular">{num(c.impressions)}</td>
                          <td className="p-3 text-right font-mono-tabular">{num(c.clicks)}</td>
                          <td className="p-3 text-right font-mono-tabular">{ctr}%</td>
                          <td className="p-3 text-right font-mono-tabular">{c.manual_revenue_bdt.toLocaleString()}</td>
                          <td className="p-3 text-right whitespace-nowrap space-x-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingAdId(c.id);
                                setNewAd({
                                  title: c.title,
                                  company_name: c.company_name,
                                  contact_email: '',
                                  placement_id: c.placement_id,
                                  headline_bn: c.headline_bn,
                                  headline_en: c.headline_en || '',
                                  cta_label_bn: c.cta_label_bn || 'বিস্তারিত দেখুন',
                                  cta_label_en: c.cta_label_en || 'Learn More',
                                  target_url: c.target_url || '/advertise',
                                  budget_bdt: c.budget_bdt,
                                  is_sponsored_content: Boolean(c.is_sponsored_content),
                                  animation_style: c.animation_style || 'fade_slide',
                                  slide_interval_ms: c.slide_interval_ms || 4500,
                                  creatives: c.creatives || [],
                                });
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1 border border-slate-300 dark:border-slate-700 rounded hover:border-[#C8102E]"
                            >
                              <Pencil className="w-3 h-3" />
                              <span>{t('সম্পাদনা', 'Edit')}</span>
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                await fetch(`/api/admin/ads/campaigns/${c.id}`, {
                                  method: 'PATCH',
                                  headers: authHeaders(),
                                  body: JSON.stringify({ is_active: !c.is_active }),
                                });
                                onPublicDataChanged();
                                void loadTab();
                              }}
                              className={`px-2.5 py-1 rounded font-semibold ${
                                c.is_active ? 'bg-emerald-600 text-white' : 'bg-slate-200 dark:bg-slate-800'
                              }`}
                            >
                              {c.is_active ? t('সক্রিয়', 'Active') : t('বিরতি', 'Paused')}
                            </button>
                            <button
                              type="button"
                              aria-label={t('মুছুন', 'Delete')}
                              onClick={async () => {
                                await fetch(`/api/admin/ads/campaigns/${c.id}`, {
                                  method: 'DELETE',
                                  headers: authHeaders(),
                                });
                                onPublicDataChanged();
                                void loadTab();
                              }}
                              className="inline-flex items-center px-2 py-1 border border-rose-200 text-rose-600 hover:bg-rose-50 rounded"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* 5. 10 Configurable Placements */}
              <div className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg">
                <h3 className="text-sm font-bold mb-3">
                  {t('১০টি কনফিগারেবল বিজ্ঞাপন স্লট (AdSense / GAM / Direct)', '10 Configurable Ad Placements & Network Readiness (AdSense / GAM / Direct)')}
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                  {adsData.placements.map((pl) => (
                    <div key={pl.id} className="p-3 border border-slate-200 dark:border-slate-800 rounded flex items-center justify-between gap-2">
                      <div>
                        <div className="font-semibold">{pl.name}</div>
                        <div className="text-slate-500">{pl.location} · {pl.size}</div>
                      </div>
                      <button
                        type="button"
                        onClick={async () => {
                          await fetch(`/api/admin/ads/placements/${pl.id}`, {
                            method: 'PATCH',
                            headers: authHeaders(),
                            body: JSON.stringify({ is_enabled: !pl.is_enabled, network_provider: pl.network_provider }),
                          });
                          onPublicDataChanged();
                          void loadTab();
                        }}
                        className={`px-2.5 py-1 rounded ${pl.is_enabled ? 'bg-[#0B192C] text-white' : 'bg-slate-200 dark:bg-slate-800'}`}
                      >
                        {pl.is_enabled ? t('চালু', 'Enabled') : t('বন্ধ', 'Disabled')}
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* TAB 6: MARKETING & UTM BUILDER */}
          {tab === 'marketing' && (
            <div className="space-y-6">
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const res = await fetch('/api/admin/marketing', {
                    method: 'POST',
                    headers: authHeaders(),
                    body: JSON.stringify(newMkt),
                  });
                  if (res.ok) {
                    notify('Marketing & UTM campaign created');
                    setNewMkt({ name: '', channel: 'Facebook', utm_source: 'facebook', utm_medium: 'social', utm_campaign: '', target_path: '/', promo_banner_text: '' });
                    onPublicDataChanged();
                    void loadTab();
                  }
                }}
                className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg space-y-3"
              >
                <h2 className="text-sm font-bold">Create Growth Campaign & UTM Link</h2>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <input
                    required
                    placeholder="Campaign Name"
                    value={newMkt.name}
                    onChange={(e) => setNewMkt({ ...newMkt, name: e.target.value })}
                    className="px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded"
                  />
                  <input
                    required
                    placeholder="utm_source (e.g. facebook)"
                    value={newMkt.utm_source}
                    onChange={(e) => setNewMkt({ ...newMkt, utm_source: e.target.value })}
                    className="px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded"
                  />
                  <input
                    required
                    placeholder="utm_campaign (e.g. winter_drive)"
                    value={newMkt.utm_campaign}
                    onChange={(e) => setNewMkt({ ...newMkt, utm_campaign: e.target.value })}
                    className="px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded"
                  />
                  <input
                    placeholder="Target Path (e.g. /districts)"
                    value={newMkt.target_path}
                    onChange={(e) => setNewMkt({ ...newMkt, target_path: e.target.value })}
                    className="px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded"
                  />
                  <input
                    placeholder="Optional Homepage Promo Banner (Bengali)"
                    value={newMkt.promo_banner_text}
                    onChange={(e) => setNewMkt({ ...newMkt, promo_banner_text: e.target.value })}
                    className="sm:col-span-2 px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded"
                  />
                </div>
                <button type="submit" className="px-4 py-2 text-xs font-semibold text-white bg-[#0B192C] hover:bg-[#C8102E] rounded">
                  Create & Generate UTM URL
                </button>
              </form>

              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800">
                    <tr>
                      <th className="p-3">Campaign</th>
                      <th className="p-3">Generated UTM URL</th>
                      <th className="p-3 text-right">Tracked Visits</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {marketingList.map((m) => {
                      const utmUrl = `${window.location.origin}${m.target_path}?utm_source=${encodeURIComponent(m.utm_source)}&utm_medium=${encodeURIComponent(m.utm_medium)}&utm_campaign=${encodeURIComponent(m.utm_campaign)}`;
                      return (
                        <tr key={m.id}>
                          <td className="p-3 font-semibold">{m.name}</td>
                          <td className="p-3 font-mono text-[11px] text-slate-600 dark:text-slate-400 break-all">{utmUrl}</td>
                          <td className="p-3 text-right font-mono-tabular">{m.visits}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 7: STAFF, RBAC & AUDIT LOGS */}
          {tab === 'users' && staffData && (
            <div className="space-y-6">
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const res = await fetch('/api/admin/users', {
                    method: 'POST',
                    headers: authHeaders(),
                    body: JSON.stringify(newStaff),
                  });
                  const j = await res.json();
                  if (res.ok) {
                    notify('Staff user created');
                    setNewStaff({ email: '', full_name: '', role_id: 'news_editor', password: '', two_factor_enabled: false });
                    void loadTab();
                  } else {
                    notify(j.error || 'Failed to create staff');
                  }
                }}
                className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg space-y-3"
              >
                <h2 className="text-sm font-bold">Create Role-Based Admin Staff Account (11 RBAC Roles + Optional TOTP 2FA)</h2>
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                  <input
                    required
                    placeholder="Full Name"
                    value={newStaff.full_name}
                    onChange={(e) => setNewStaff({ ...newStaff, full_name: e.target.value })}
                    className="px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded"
                  />
                  <input
                    required
                    type="email"
                    placeholder="Email Address"
                    value={newStaff.email}
                    onChange={(e) => setNewStaff({ ...newStaff, email: e.target.value })}
                    className="px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded"
                  />
                  <select
                    value={newStaff.role_id}
                    onChange={(e) => setNewStaff({ ...newStaff, role_id: e.target.value })}
                    className="px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded"
                  >
                    {RBAC_ROLES.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name}
                      </option>
                    ))}
                  </select>
                  <input
                    required
                    type="password"
                    minLength={8}
                    placeholder="Password (min 8 chars)"
                    value={newStaff.password}
                    onChange={(e) => setNewStaff({ ...newStaff, password: e.target.value })}
                    className="px-3 py-2 text-xs bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded"
                  />
                </div>
                <label className="inline-flex items-center gap-2 text-xs mr-4">
                  <input
                    type="checkbox"
                    checked={newStaff.two_factor_enabled}
                    onChange={(e) => setNewStaff({ ...newStaff, two_factor_enabled: e.target.checked })}
                  />
                  <span>Enable RFC 6238 Authenticator 2FA immediately</span>
                </label>
                <button type="submit" className="px-4 py-2 text-xs font-semibold text-white bg-[#C8102E] rounded">
                  Create Staff Account
                </button>
              </form>

              {totpReveal && (
                <div className="p-4 rounded-lg bg-amber-50 dark:bg-amber-950/50 border border-amber-300 dark:border-amber-800 text-xs space-y-2">
                  <div className="flex items-center justify-between">
                    <strong className="text-amber-900 dark:text-amber-200">
                      Authenticator 2FA Secret Ready for {totpReveal.email}
                    </strong>
                    <button type="button" onClick={() => setTotpReveal(null)} className="underline">
                      Dismiss
                    </button>
                  </div>
                  <div>
                    Base32 Secret: <code className="font-mono font-bold px-2 py-0.5 bg-white dark:bg-slate-900 rounded">{totpReveal.secret}</code>
                  </div>
                  <div className="font-mono text-[11px] break-all text-slate-600 dark:text-slate-400">
                    URI: {totpReveal.otpauthUri}
                  </div>
                </div>
              )}

              <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800">
                    <tr>
                      <th className="p-3">Staff Member</th>
                      <th className="p-3">Role</th>
                      <th className="p-3">2FA</th>
                      <th className="p-3">Last Login</th>
                      <th className="p-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {staffData.users.map((u) => (
                      <tr key={u.id}>
                        <td className="p-3">
                          <div className="font-bold">{u.full_name}</div>
                          <div className="text-slate-500">{u.email}</div>
                        </td>
                        <td className="p-3">
                          <select
                            disabled={u.id === user.id}
                            value={u.role_id}
                            onChange={async (e) => {
                              const res = await fetch(`/api/admin/users/${u.id}`, {
                                method: 'PATCH',
                                headers: authHeaders(),
                                body: JSON.stringify({ role_id: e.target.value }),
                              });
                              if (res.ok) {
                                notify('Role updated');
                                void loadTab();
                              } else {
                                const j = await res.json();
                                notify(j.error || 'Role update failed');
                              }
                            }}
                            className="px-2 py-1 bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded disabled:opacity-60"
                          >
                            {RBAC_ROLES.map((r) => (
                              <option key={r.id} value={r.id}>
                                {r.name}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="p-3">
                          <button
                            type="button"
                            onClick={async () => {
                              const enable = !u.two_factor_enabled;
                              const res = await fetch(`/api/admin/users/${u.id}/2fa`, {
                                method: 'POST',
                                headers: authHeaders(),
                                body: JSON.stringify({ enabled: enable }),
                              });
                              const j = await res.json();
                              if (res.ok) {
                                if (j.secret) {
                                  setTotpReveal({ email: u.email, secret: j.secret, otpauthUri: j.otpauthUri });
                                }
                                notify(enable ? `2FA TOTP enabled for ${u.email}` : `2FA disabled for ${u.email}`);
                                void loadTab();
                              }
                            }}
                            className={`px-2 py-1 rounded font-semibold ${
                              u.two_factor_enabled ? 'bg-indigo-600 text-white' : 'border border-slate-300 dark:border-slate-700'
                            }`}
                          >
                            {u.two_factor_enabled ? 'TOTP ON' : 'Enable 2FA'}
                          </button>
                        </td>
                        <td className="p-3 font-mono-tabular">{u.last_login_at ? formatTime(u.last_login_at, 'short') : 'Never'}</td>
                        <td className="p-3 text-right whitespace-nowrap space-x-1.5">
                          <button
                            type="button"
                            disabled={u.id === user.id}
                            onClick={async () => {
                              await fetch(`/api/admin/users/${u.id}`, {
                                method: 'PATCH',
                                headers: authHeaders(),
                                body: JSON.stringify({ is_active: !u.is_active }),
                              });
                              void loadTab();
                            }}
                            className={`px-2.5 py-1 rounded disabled:opacity-50 ${
                              u.is_active ? 'bg-emerald-600 text-white' : 'bg-slate-300 text-slate-800'
                            }`}
                          >
                            {u.is_active ? 'Active' : 'Disabled'}
                          </button>
                          {u.role_id !== 'super_admin' && (
                            <button
                              type="button"
                              aria-label={`Delete ${u.email}`}
                              onClick={async () => {
                                const res = await fetch(`/api/admin/users/${u.id}`, {
                                  method: 'DELETE',
                                  headers: authHeaders(),
                                });
                                if (res.ok) {
                                  notify(`Removed staff account ${u.email}`);
                                  void loadTab();
                                }
                              }}
                              className="p-1 text-rose-600 hover:bg-rose-50 rounded"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg">
                <h3 className="text-sm font-bold mb-3">Administrative Security Audit Logs</h3>
                <div className="space-y-1.5 text-xs">
                  {staffData.logs.slice(0, 15).map((l) => (
                    <div key={l.id} className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                      <span>
                        <strong>{l.user_email || 'system'}</strong> — {l.action} {l.details ? `(${l.details})` : ''}
                      </span>
                      <span className="font-mono-tabular text-slate-400">{formatTime(l.created_at, 'short')}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {tab === 'seo' && <SeoPanel token={token} canWrite={canAccess('*')} notify={notify} />}

          {/* TAB 8: WEBSITE SETTINGS, SEO & CORRECTIONS */}
          {tab === 'settings' && settingsData && (
            <div className="space-y-6">
              <div className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-bold">Website, SEO & Data Retention Settings</h2>
                  <div className="flex gap-3 text-xs">
                    <a href="/sitemap.xml" target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-[#C8102E] hover:underline">
                      <span>sitemap.xml</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                    <a href="/robots.txt" target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-[#C8102E] hover:underline">
                      <span>robots.txt</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                  {Object.entries(settingsForm).map(([key, val]) => (
                    <div key={key}>
                      <label htmlFor={`setting-${key}`} className="block font-semibold mb-1 capitalize">
                        {key.replace(/_/g, ' ')}
                      </label>
                      <input
                        id={`setting-${key}`}
                        value={val}
                        onChange={(e) => setSettingsForm({ ...settingsForm, [key]: e.target.value })}
                        className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded"
                      />
                    </div>
                  ))}
                </div>

                {canAccess('*') && (
                  <button
                    type="button"
                    onClick={async () => {
                      const res = await fetch('/api/admin/settings', {
                        method: 'PUT',
                        headers: authHeaders(),
                        body: JSON.stringify({ settings: settingsForm }),
                      });
                      if (res.ok) {
                        notify('Website settings saved');
                        onPublicDataChanged();
                      }
                    }}
                    className="px-4 py-2 text-xs font-semibold text-white bg-[#0B192C] hover:bg-[#C8102E] rounded"
                  >
                    Save Settings
                  </button>
                )}
              </div>

              <div className="p-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg">
                <h3 className="text-sm font-bold mb-3">Correction & Takedown Queue</h3>
                {settingsData.corrections.length === 0 ? (
                  <p className="text-xs text-slate-500">No pending publisher takedown or correction requests.</p>
                ) : (
                  <div className="space-y-3 text-xs">
                    {settingsData.corrections.map((c) => (
                      <div key={c.id} className="p-3 border border-slate-200 dark:border-slate-800 rounded flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div>
                          <div className="font-bold">
                            {c.publisher_name} ({c.requester_email}) · {c.request_type} [{c.status}]
                          </div>
                          <p className="text-slate-600 dark:text-slate-400 mt-0.5">{c.details}</p>
                        </div>
                        {c.status === 'pending' && (
                          <div className="flex gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={async () => {
                                await fetch(`/api/admin/corrections/${c.id}`, {
                                  method: 'PATCH',
                                  headers: authHeaders(),
                                  body: JSON.stringify({ status: 'resolved', resolution_note: 'Reviewed by editor' }),
                                });
                                void loadTab();
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1 bg-emerald-600 text-white rounded"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              <span>Resolve</span>
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                await fetch(`/api/admin/corrections/${c.id}`, {
                                  method: 'PATCH',
                                  headers: authHeaders(),
                                  body: JSON.stringify({ status: 'rejected', resolution_note: 'Declined' }),
                                });
                                void loadTab();
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1 bg-rose-600 text-white rounded"
                            >
                              <XCircle className="w-3.5 h-3.5" />
                              <span>Reject</span>
                            </button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* NEW MODULAR CONTROL CENTER TABS */}
          {tab === 'daily_report' && (
            <DailyReportPanel token={token} isSuperAdmin={canAccess('*')} onPublicDataChanged={onPublicDataChanged} notify={notify} />
          )}
          {tab === 'website_content' && (
            <AdminWebsiteContentTab
              token={token}
              canEditSettings={canAccess('*')}
              canEditAbout={canAccess('about:write')}
              onPublicDataChanged={onPublicDataChanged}
              notify={notify}
            />
          )}
          {tab === 'categories' && (
            <CategoriesPanel token={token} isSuperAdmin={canAccess('*')} onPublicDataChanged={onPublicDataChanged} notify={notify} />
          )}
          {tab === 'media' && (
            <MediaLibraryPanel token={token} isSuperAdmin={canAccess('*')} onPublicDataChanged={onPublicDataChanged} notify={notify} />
          )}
          {tab === 'contacts' && (
            <ContactInboxPanel token={token} isSuperAdmin={canAccess('*')} onPublicDataChanged={onPublicDataChanged} notify={notify} />
          )}
          {tab === 'security' && (
            <SecurityConsolePanel token={token} isSuperAdmin={canAccess('*')} onPublicDataChanged={onPublicDataChanged} notify={notify} />
          )}
          {tab === 'health' && (
            <SystemHealthPanel token={token} isSuperAdmin={canAccess('*')} onPublicDataChanged={onPublicDataChanged} notify={notify} />
          )}
          {tab === 'backups' && (
            <BackupConsolePanel token={token} isSuperAdmin={canAccess('*')} onPublicDataChanged={onPublicDataChanged} notify={notify} />
          )}
          {tab === 'integrations' && <IntegrationsAndLogsPanel token={token} />}
        </main>
      </div>
    </div>
  );
};
