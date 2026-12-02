import React, { useCallback, useEffect, useRef, useState } from 'react';
import { BreakingTicker } from './components/BreakingTicker';
import { ConsentBanner } from './components/ConsentBanner';
import { PublicFooter } from './components/PublicFooter';
import { PublicHeader } from './components/PublicHeader';
import { LanguageProvider } from './contexts/LanguageContext';
import { AdminDashboardPage } from './pages/AdminDashboardPage';
import { AdminLoginPage } from './pages/AdminLoginPage';
import { ArticlePage } from './pages/ArticlePage';
import { DistrictsPage } from './pages/DistrictsPage';
import { HomePage } from './pages/HomePage';
import { InstitutionalPages } from './pages/InstitutionalPages';
import { LatestNewsPage } from './pages/LatestNewsPage';
import { PublisherDetailPage } from './pages/PublisherDetailPage';
import { SearchPage } from './pages/SearchPage';
import type { AdminUser, PublicBootstrapData } from './types/news';
import { navigateTo, trackAnalyticsEvent } from './utils/clientApi';

function AppContent() {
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

  // Admin routes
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

  const categoryMatch = path.match(/^\/category\/([^/]+)$/);
  const articleMatch = path.match(/^\/article\/([^/]+)$/);
  const publisherMatch = path.match(/^\/publishers\/([^/]+)$/);
  const activeCategory = categoryMatch ? categoryMatch[1] : undefined;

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
      />
      {bootstrapData.settings.breaking_ticker_enabled !== 'false' && (
        <BreakingTicker articles={bootstrapData.articles} />
      )}
      <div className="flex-1">{renderPublicView()}</div>
      <PublicFooter />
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
