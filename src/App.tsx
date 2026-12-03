import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ShieldAlert, Wrench } from 'lucide-react';
import { BreakingTicker } from './components/BreakingTicker';
import { ConsentBanner } from './components/ConsentBanner';
import { PublicFooter } from './components/PublicFooter';
import { PublicHeader } from './components/PublicHeader';
import { LanguageProvider, useLanguage } from './contexts/LanguageContext';
import { AdminDashboardPage } from './pages/AdminDashboardPage';
import { AdminLoginPage } from './pages/AdminLoginPage';
import { ArticlePage } from './pages/ArticlePage';
import { DistrictsPage } from './pages/DistrictsPage';
import { HomePage } from './pages/HomePage';
import { InstitutionalPages } from './pages/InstitutionalPages';
import { LatestNewsPage } from './pages/LatestNewsPage';
import { PublisherDetailPage } from './pages/PublisherDetailPage';
import { SearchPage } from './pages/SearchPage';
import {
  parseHomepageSections,
  resolveBengaliFontStack,
  resolveEnglishFontStack,
  sanitizeHexColor,
} from './shared/platformHelpers';
import type { AdminUser, PublicBootstrapData } from './types/news';
import { navigateTo, trackAnalyticsEvent } from './utils/clientApi';

function setMetaContent(selector: string, content: string, attrName: 'name' | 'property' = 'name', attrVal?: string) {
  let el = document.head.querySelector<HTMLMetaElement>(selector);
  if (!el && attrVal) {
    el = document.createElement('meta');
    el.setAttribute(attrName, attrVal);
    document.head.appendChild(el);
  }
  if (el) el.setAttribute('content', content);
}

function AppContent() {
  const { lang, t } = useLanguage();
  const [path, setPath] = useState(() => window.location.pathname);
  const [darkMode, setDarkMode] = useState(() => {
    try {
      return localStorage.getItem('nextnews_theme') === 'dark';
    } catch {
      return false;
    }
  });

  const [bootstrapData, setBootstrapData] = useState<PublicBootstrapData | null>(null);
  const [loading, setLoading] = useState(true);

  // Admin auth held strictly in JS/React memory (never stored in localStorage/sessionStorage)
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [adminUser, setAdminUser] = useState<AdminUser | null>(null);
  const pageEnteredAtRef = useRef<number>(Date.now());
  const currentTrackedPathRef = useRef<string>(window.location.pathname);

  const loadBootstrap = useCallback(async () => {
    try {
      const res = await fetch('/api/public/bootstrap');
      if (res.ok) {
        const json = (await res.json()) as PublicBootstrapData;
        setBootstrapData(json);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadBootstrap();
  }, [loadBootstrap]);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
    try {
      localStorage.setItem('nextnews_theme', darkMode ? 'dark' : 'light');
    } catch {
      // ignore
    }
  }, [darkMode]);

  useEffect(() => {
    const onPop = () => setPath(window.location.pathname);
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  // Apply dynamic Super Admin branding, typography, favicon & SEO tags
  useEffect(() => {
    if (!bootstrapData?.settings) return;
    const s = bootstrapData.settings;
    const root = document.documentElement;

    root.style.setProperty('--brand-primary', sanitizeHexColor(s.brand_primary_color, '#0B192C'));
    root.style.setProperty('--brand-accent', sanitizeHexColor(s.brand_accent_color, '#C8102E'));
    root.style.setProperty('--font-bengali', resolveBengaliFontStack(s.font_bn_preset));
    root.style.setProperty('--font-display', resolveEnglishFontStack(s.font_en_preset));

    const fontSizePx = Number(s.base_font_size_px || 16);
    if (Number.isFinite(fontSizePx) && fontSizePx >= 13 && fontSizePx <= 20) {
      root.style.fontSize = `${fontSizePx}px`;
    }

    const faviconUrl = (s.favicon_url || '').trim();
    if (faviconUrl && (faviconUrl.startsWith('/api/media/') || faviconUrl.startsWith('https://'))) {
      let link = document.head.querySelector<HTMLLinkElement>('link[rel="icon"]');
      if (!link) {
        link = document.createElement('link');
        link.rel = 'icon';
        document.head.appendChild(link);
      }
      link.href = faviconUrl;
    }

    if (path.startsWith('/admin')) return;

    const baseSiteUrl = (s.site_url || window.location.origin).replace(/\/+$/, '');
    const canonicalUrl = `${baseSiteUrl}${path === '/' ? '/' : path}`;
    let canonicalLink = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (!canonicalLink) {
      canonicalLink = document.createElement('link');
      canonicalLink.rel = 'canonical';
      document.head.appendChild(canonicalLink);
    }
    canonicalLink.href = canonicalUrl;
    setMetaContent('meta[property="og:url"]', canonicalUrl, 'property', 'og:url');

    // Update page-level title & description for non-article routes (ArticlePage sets per-article SEO)
    if (!path.startsWith('/article/')) {
      const siteName = s.site_name || 'NEXT NEWS BD';
      const defaultDesc =
        s.seo_description ||
        'NEXT NEWS BD থেকে বাংলাদেশের শীর্ষ জাতীয় ও আন্তর্জাতিক সংবাদমাধ্যমের সর্বশেষ খবর, ৬৪ জেলার সংবাদ ও যাচাইকৃত বিশ্লেষণ এক জায়গায় পড়ুন।';

      const catMatch = path.match(/^\/category\/([^/]+)$/);
      const defaultHomeHeadline = t(
        `${siteName} — বাংলাদেশের এআই-চালিত জাতীয় সংবাদ ও মিডিয়া ইন্টেলিজেন্স প্ল্যাটফর্ম`,
        `${siteName} — AI-Powered National News & Media Intelligence Platform`
      );
      const rawTemplate = (s.seo_title_template || '').trim();
      let pageTitle = defaultHomeHeadline;
      if (rawTemplate && !rawTemplate.includes('{title}')) {
        pageTitle = rawTemplate;
      }
      let pageDesc = defaultDesc;

      if (catMatch) {
        const matchedCat = bootstrapData.categories?.find(
          (c) => c.slug === catMatch[1] || c.id === catMatch[1]
        );
        if (matchedCat) {
          const catTitle = lang === 'en' ? matchedCat.nameEn : matchedCat.nameBn;
          pageTitle =
            matchedCat.seoTitle ||
            (rawTemplate.includes('{title}')
              ? rawTemplate.replace('{title}', catTitle)
              : `${catTitle} | ${siteName}`);
          pageDesc = matchedCat.seoDescription || defaultDesc;
        }
      } else if (path === '/about') {
        const label = t('আমাদের সম্পর্কে', 'About Us');
        pageTitle = rawTemplate.includes('{title}') ? rawTemplate.replace('{title}', label) : `${label} | ${siteName}`;
      } else if (path === '/sources') {
        const label = t('সংবাদ সূত্র ডিরেক্টরি', 'Publisher Directory');
        pageTitle = rawTemplate.includes('{title}') ? rawTemplate.replace('{title}', label) : `${label} | ${siteName}`;
      } else if (path === '/districts') {
        const label = t('৬৪ জেলার সংবাদ', '64 Districts News');
        pageTitle = rawTemplate.includes('{title}') ? rawTemplate.replace('{title}', label) : `${label} | ${siteName}`;
      } else if (path === '/advertise') {
        const label = t('বিজ্ঞাপন ও স্পন্সরশিপ', 'Advertise & Sponsorship');
        pageTitle = rawTemplate.includes('{title}') ? rawTemplate.replace('{title}', label) : `${label} | ${siteName}`;
      } else if (path === '/contact') {
        const label = t('যোগাযোগ', 'Contact');
        pageTitle = rawTemplate.includes('{title}') ? rawTemplate.replace('{title}', label) : `${label} | ${siteName}`;
      }

      document.title = pageTitle;
      setMetaContent('meta[name="description"]', pageDesc, 'name', 'description');
      setMetaContent('meta[property="og:title"]', pageTitle, 'property', 'og:title');
      setMetaContent('meta[property="og:description"]', pageDesc, 'property', 'og:description');
    }
  }, [bootstrapData, path, lang, t]);

  // Track real pageviews and time spent on site for public portal pages
  useEffect(() => {
    if (path.startsWith('/admin')) return;
    pageEnteredAtRef.current = Date.now();
    currentTrackedPathRef.current = path + window.location.search;

    if (!path.startsWith('/article/')) {
      void trackAnalyticsEvent({
        eventType: 'pageview',
        pagePath: currentTrackedPathRef.current,
      });
    }

    const flushEngagement = () => {
      const elapsedSec = Math.round((Date.now() - pageEnteredAtRef.current) / 1000);
      if (elapsedSec >= 2 && !currentTrackedPathRef.current.startsWith('/admin')) {
        pageEnteredAtRef.current = Date.now();
        const artMatch = currentTrackedPathRef.current.match(/^\/article\/([^/?]+)/);
        void trackAnalyticsEvent({
          eventType: 'engagement',
          pagePath: currentTrackedPathRef.current,
          articleId: artMatch ? artMatch[1] : undefined,
          durationSeconds: Math.min(3600, elapsedSec),
          keepalive: true,
        });
      }
    };

    const onVisibility = () => {
      if (document.visibilityState === 'hidden') flushEngagement();
    };
    window.addEventListener('pagehide', flushEngagement);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      flushEngagement();
      window.removeEventListener('pagehide', flushEngagement);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [path]);

  // Admin routes (always accessible even in Maintenance Mode)
  if (path === '/admin/login') {
    return (
      <AdminLoginPage
        onAuthenticated={(token, user) => {
          setAdminToken(token);
          setAdminUser(user);
        }}
      />
    );
  }

  if (path.startsWith('/admin')) {
    if (!adminToken || !adminUser) {
      return (
        <AdminLoginPage
          onAuthenticated={(token, user) => {
            setAdminToken(token);
            setAdminUser(user);
          }}
        />
      );
    }
    return (
      <AdminDashboardPage
        token={adminToken}
        user={adminUser}
        onLogout={async () => {
          await fetch('/api/admin/auth/logout', {
            method: 'POST',
            headers: { Authorization: `Bearer ${adminToken}` },
          }).catch(() => {});
          setAdminToken(null);
          setAdminUser(null);
          navigateTo('/admin/login');
        }}
        onPublicDataChanged={() => void loadBootstrap()}
      />
    );
  }

  // Public News Portal Loading State
  if (loading || !bootstrapData) {
    return (
      <div className="min-h-screen bg-white dark:bg-[#090E1A] text-slate-900 dark:text-slate-100">
        <div className="max-w-7xl mx-auto px-4 py-10 space-y-6">
          <div className="h-12 bg-slate-200 dark:bg-slate-800 rounded animate-pulse" />
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-7 h-80 bg-slate-200 dark:bg-slate-800 rounded animate-pulse" />
            <div className="lg:col-span-5 h-80 bg-slate-200 dark:bg-slate-800 rounded animate-pulse" />
          </div>
        </div>
      </div>
    );
  }

  // Public Maintenance Mode Guard (Super Admin routes stay open above)
  if (bootstrapData.settings?.maintenance_mode === 'true') {
    const siteName = bootstrapData.settings.site_name || 'NEXT NEWS BD';
    const msgBn =
      bootstrapData.settings.maintenance_message_bn ||
      'পরিকল্পিত রক্ষণাবেক্ষণ ও কারিগরি উন্নয়নের কাজ চলছে। অনুগ্রহ করে কিছুক্ষণ পর আবার চেষ্টা করুন।';
    const msgEn =
      bootstrapData.settings.maintenance_message_en ||
      'Scheduled system maintenance is currently underway. Please check back shortly.';

    return (
      <div className="min-h-screen flex flex-col items-center justify-center bg-slate-50 dark:bg-[#090E1A] text-slate-900 dark:text-slate-100 px-4 py-12">
        <div className="max-w-xl w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-8 text-center space-y-5 shadow-sm">
          <div className="w-14 h-14 mx-auto rounded-full bg-amber-100 dark:bg-amber-950/60 flex items-center justify-center text-amber-600 dark:text-amber-400">
            <Wrench className="w-7 h-7" aria-hidden="true" />
          </div>
          <div className="space-y-2">
            <p className="text-xs font-bold uppercase tracking-wider text-[var(--brand-accent)]">{siteName}</p>
            <h1 className="text-2xl font-extrabold text-slate-900 dark:text-white">
              {t('রক্ষণাবেক্ষণ মোড চালু রয়েছে', 'Scheduled Maintenance Underway')}
            </h1>
          </div>
          <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            {lang === 'en' ? msgEn : msgBn}
          </p>
          <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-center gap-4 text-xs">
            <button
              type="button"
              onClick={() => void loadBootstrap()}
              className="px-4 py-2 rounded-lg font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700"
            >
              {t('পুনরায় চেষ্টা করুন', 'Check Again')}
            </button>
            <a
              href="/admin/login"
              onClick={(e) => {
                e.preventDefault();
                navigateTo('/admin/login');
              }}
              className="inline-flex items-center gap-1.5 text-slate-500 hover:text-[var(--brand-accent)] font-medium"
            >
              <ShieldAlert className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{t('অ্যাডমিন কনসোল', 'Admin Console')}</span>
            </a>
          </div>
        </div>
      </div>
    );
  }

  const categoryMatch = path.match(/^\/category\/([^/]+)$/);
  const articleMatch = path.match(/^\/article\/([^/]+)$/);
  const publisherMatch = path.match(/^\/publishers\/([^/]+)$/);
  const activeCategory = categoryMatch ? categoryMatch[1] : undefined;

  const sectionOrder = parseHomepageSections(bootstrapData.settings?.homepage_sections_json);
  const tickerSectionEnabled = sectionOrder.find((s) => s.id === 'breaking_ticker')?.enabled !== false;

  const renderPublicView = () => {
    if (articleMatch) {
      return <ArticlePage articleId={articleMatch[1]} ads={bootstrapData.ads} />;
    }
    if (publisherMatch) {
      return <PublisherDetailPage slug={publisherMatch[1]} />;
    }
    if (path === '/latest-news') {
      return <LatestNewsPage data={bootstrapData} />;
    }
    if (path === '/districts') {
      return <DistrictsPage data={bootstrapData} />;
    }
    if (path === '/search') {
      return <SearchPage data={bootstrapData} />;
    }
    if (
      path === '/sources' ||
      path === '/corrections' ||
      path === '/about' ||
      path === '/editorial-policy' ||
      path === '/privacy' ||
      path === '/terms' ||
      path === '/advertise' ||
      path === '/contact'
    ) {
      return <InstitutionalPages page={path.slice(1) as 'sources'} data={bootstrapData} />;
    }
    return <HomePage data={bootstrapData} activeCategory={activeCategory} />;
  };

  return (
    <div className="min-h-screen flex flex-col overflow-x-clip bg-white dark:bg-[#090E1A] text-slate-900 dark:text-slate-100">
      <PublicHeader
        currentPath={path}
        darkMode={darkMode}
        onToggleDarkMode={() => setDarkMode((d) => !d)}
        activeCategory={activeCategory}
        data={bootstrapData}
      />
      {bootstrapData.settings.breaking_ticker_enabled !== 'false' && tickerSectionEnabled && (
        <BreakingTicker articles={bootstrapData.articles} />
      )}
      <div className="flex-1">{renderPublicView()}</div>
      <PublicFooter data={bootstrapData} />
      <ConsentBanner />
    </div>
  );
}

export function App() {
  return (
    <LanguageProvider>
      <AppContent />
    </LanguageProvider>
  );
}

export default App;
