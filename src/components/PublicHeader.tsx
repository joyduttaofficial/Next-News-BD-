import React, { useEffect, useMemo, useState } from 'react';
import { Calendar, Clock, Languages, LogIn, Menu, Moon, Search, Sun, X } from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';
import { formatLiveHeaderDateTime } from '../shared/adHelpers';
import { NEWS_CATEGORIES } from '../shared/bangladeshData';
import type { CategoryItem, PublicBootstrapData } from '../types/news';
import { navigateTo } from '../utils/clientApi';

interface PublicHeaderProps {
  currentPath: string;
  darkMode: boolean;
  onToggleDarkMode: () => void;
  onSelectCategory?: (categoryId: string) => void;
  activeCategory?: string;
  data?: PublicBootstrapData;
}

export const PublicHeader: React.FC<PublicHeaderProps> = ({
  currentPath,
  darkMode,
  onToggleDarkMode,
  onSelectCategory,
  activeCategory,
  data,
}) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [now, setNow] = useState(() => new Date());
  const { lang, setLang, t } = useLanguage();

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const settings = data?.settings || {};
  const siteName = (settings.site_name || 'NEXT NEWS BD').trim() || 'NEXT NEWS BD';
  const brandParts = siteName.split(' ');
  const brandMain = brandParts.length > 1 ? brandParts.slice(0, -1).join(' ') : siteName;
  const brandLast = brandParts.length > 1 ? brandParts[brandParts.length - 1] : '';
  const customLogoUrl = (settings.brand_logo_url || '').trim();

  const showClock = settings.header_show_clock !== 'false';
  const showSearch = settings.header_show_search !== 'false';
  const showLangToggle = settings.header_show_lang_toggle !== 'false';
  const showThemeToggle = settings.header_show_theme_toggle !== 'false';

  const { dateLabel, timeLabel } = formatLiveHeaderDateTime(now, lang);

  const visibleCategories: CategoryItem[] = useMemo(() => {
    const source = data?.categories && data.categories.length > 0 ? data.categories : NEWS_CATEGORIES;
    return source
      .filter((c) => c.isVisible !== false)
      .sort((a, b) => (a.displayOrder ?? 99) - (b.displayOrder ?? 99));
  }, [data?.categories]);

  const catLookup = useMemo(() => new Map(visibleCategories.map((c) => [c.id, c])), [visibleCategories]);

  const primaryLinks = useMemo(() => {
    const base = [
      { label: t('প্রচ্ছদ', 'Home'), path: '/', catId: 'latest' },
      { label: t('সর্বশেষ', 'Latest'), path: '/latest-news', catId: 'latest_feed' },
    ];
    const coreIds = ['bangladesh', 'politics', 'economy', 'international', 'sports'];
    for (const cid of coreIds) {
      const cat = catLookup.get(cid);
      if (cat) {
        base.push({
          label: lang === 'en' ? cat.nameEn : cat.nameBn,
          path: `/category/${cat.slug}`,
          catId: cat.id,
        });
      }
    }
    const districtsCat = catLookup.get('districts');
    if (districtsCat || visibleCategories.length === 0) {
      base.push({
        label: districtsCat ? (lang === 'en' ? districtsCat.nameEn : districtsCat.nameBn) : t('৬৪ জেলা', 'Districts'),
        path: '/districts',
        catId: 'districts',
      });
    }
    return base;
  }, [catLookup, lang, t, visibleCategories.length]);

  const secondaryCategories = useMemo(
    () =>
      visibleCategories.filter(
        (c) => !primaryLinks.some((p) => p.catId === c.id) && c.id !== 'latest' && c.id !== 'top'
      ),
    [visibleCategories, primaryLinks]
  );

  const handleLinkClick = (e: React.MouseEvent, item: { path: string; catId: string }) => {
    e.preventDefault();
    setMobileMenuOpen(false);
    if (item.path === '/districts' || item.path === '/latest-news') {
      navigateTo(item.path);
      return;
    }
    if (item.path === '/') {
      onSelectCategory?.('latest');
      navigateTo('/');
      return;
    }
    onSelectCategory?.(item.catId);
    navigateTo(item.path);
  };

  return (
    <header className="sticky top-0 z-40 bg-white/95 dark:bg-[#0B1120]/95 backdrop-blur border-b border-slate-200 dark:border-slate-800">
      {/* Main Top Bar */}
      <div className="max-w-7xl mx-auto px-3 sm:px-4 h-16 flex items-center justify-between gap-1.5 sm:gap-3 md:gap-6">
        {/* Zone 1: Brand Wordmark / Dynamic Uploaded Logo */}
        <a
          href="/"
          onClick={(e) => {
            e.preventDefault();
            onSelectCategory?.('latest');
            navigateTo('/');
          }}
          className="inline-flex items-center gap-1.5 sm:gap-2.5 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[var(--brand-accent)] rounded"
          aria-label={t(`${siteName} প্রচ্ছদ`, `${siteName} Home`)}
        >
          {customLogoUrl ? (
            <img
              src={customLogoUrl}
              alt={siteName}
              className="h-8 w-auto max-w-[140px] object-contain shrink-0 rounded"
            />
          ) : (
            <svg
              width="30"
              height="30"
              viewBox="0 0 64 64"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
              aria-hidden="true"
              className="w-6 h-6 sm:w-[30px] sm:h-[30px] shrink-0"
            >
              <rect width="64" height="64" rx="10" fill="var(--brand-primary, #0B192C)" />
              <path d="M16 46V18h7l14 17V18h7v28h-7L23 29v17h-7z" fill="#FFFFFF" />
              <rect x="46" y="18" width="6" height="10" fill="var(--brand-accent, #C8102E)" />
            </svg>
          )}
          <span className="font-display text-[15px] sm:text-xl font-extrabold tracking-tight text-[var(--brand-primary)] dark:text-white">
            {brandMain} {brandLast && <span className="text-[var(--brand-accent)]">{brandLast}</span>}
          </span>
        </a>

        {/* Zone 2: Primary Single-Line Navigation */}
        <nav
          aria-label={t('প্রধান সংবাদ বিভাগ', 'Main News Categories')}
          className="hidden lg:flex items-center gap-4 xl:gap-5 text-sm font-semibold text-slate-700 dark:text-slate-300"
        >
          {primaryLinks.map((item) => {
            const isActive =
              (item.path === '/' && currentPath === '/' && (!activeCategory || activeCategory === 'latest')) ||
              currentPath === item.path ||
              (activeCategory === item.catId && currentPath.startsWith('/category'));
            return (
              <a
                key={item.path}
                href={item.path}
                onClick={(e) => handleLinkClick(e, item)}
                className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
                  isActive
                    ? 'border-[var(--brand-accent)] text-[var(--brand-primary)] dark:text-white'
                    : 'border-transparent hover:text-[var(--brand-accent)] dark:hover:text-rose-400'
                }`}
              >
                {item.label}
              </a>
            );
          })}
        </nav>

        {/* Zone 3: Language Switcher, Search, Super Admin Login & Theme Controls */}
        <div className="flex items-center gap-1 sm:gap-2 shrink-0">
          {showLangToggle && (
            <div
              role="group"
              aria-label={t('ভাষা পরিবর্তন করুন', 'Switch Language')}
              className="inline-flex items-center rounded-md border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 p-0.5 shrink-0"
            >
              <Languages className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 mx-1.5 hidden sm:block" aria-hidden="true" />
              <button
                type="button"
                onClick={() => setLang('bn')}
                aria-pressed={lang === 'bn'}
                className={`px-1.5 sm:px-2 py-1 text-[11px] sm:text-xs font-semibold rounded transition-colors whitespace-nowrap ${
                  lang === 'bn'
                    ? 'bg-[var(--brand-primary)] text-white dark:bg-[var(--brand-accent)]'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                বাংলা
              </button>
              <button
                type="button"
                onClick={() => setLang('en')}
                aria-pressed={lang === 'en'}
                aria-label="English"
                className={`px-1.5 sm:px-2 py-1 text-[11px] sm:text-xs font-semibold rounded transition-colors whitespace-nowrap ${
                  lang === 'en'
                    ? 'bg-[var(--brand-primary)] text-white dark:bg-[var(--brand-accent)]'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <span className="sm:hidden">EN</span>
                <span className="hidden sm:inline">English</span>
              </button>
            </div>
          )}

          {showSearch && (
            <button
              type="button"
              onClick={() => navigateTo('/search')}
              aria-label={t('সংবাদ খুঁজুন', 'Search News')}
              className="inline-flex items-center justify-center gap-1.5 w-8 h-8 sm:w-auto sm:h-auto sm:px-3 sm:py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-md transition-colors whitespace-nowrap shrink-0"
            >
              <Search className="w-4 h-4" aria-hidden="true" />
              <span className="hidden xl:inline">{t('খোঁজ', 'Search')}</span>
            </button>
          )}

          {/* Super Admin / Staff Login Button */}
          <button
            type="button"
            onClick={() => navigateTo('/admin/login')}
            aria-label={t('অ্যাডমিন ও স্টাফ লগইন', 'Admin & Staff Login')}
            title={t('অ্যাডমিন ও স্টাফ লগইন', 'Admin & Staff Login')}
            className="inline-flex items-center justify-center gap-1.5 w-8 h-8 sm:w-auto sm:h-auto sm:px-3 sm:py-2 text-xs font-semibold text-white bg-[var(--brand-primary)] hover:bg-[var(--brand-accent)] dark:bg-[var(--brand-accent)] dark:hover:bg-rose-700 rounded-md transition-colors whitespace-nowrap shrink-0"
          >
            <LogIn className="w-4 h-4" aria-hidden="true" />
            <span className="hidden sm:inline">{t('লগইন', 'Login')}</span>
          </button>

          {showThemeToggle && (
            <button
              type="button"
              onClick={onToggleDarkMode}
              aria-label={darkMode ? t('লাইট মোড চালু করুন', 'Enable Light Mode') : t('ডার্ক মোড চালু করুন', 'Enable Dark Mode')}
              className="inline-flex items-center justify-center w-8 h-8 sm:w-9 sm:h-9 text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-md transition-colors shrink-0"
            >
              {darkMode ? <Sun className="w-4 h-4" aria-hidden="true" /> : <Moon className="w-4 h-4" aria-hidden="true" />}
            </button>
          )}

          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            aria-label={mobileMenuOpen ? t('মেনু বন্ধ করুন', 'Close Menu') : t('সকল বিভাগ ও মেনু খুলুন', 'Open Categories & Menu')}
            aria-expanded={mobileMenuOpen}
            className="lg:hidden inline-flex items-center justify-center w-8 h-8 sm:w-9 sm:h-9 text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 rounded-md shrink-0"
          >
            {mobileMenuOpen ? <X className="w-4 h-4 sm:w-5 sm:h-5" /> : <Menu className="w-4 h-4 sm:w-5 sm:h-5" />}
          </button>
        </div>
      </div>

      {/* Secondary Category Bar (Desktop) */}
      <div className="hidden lg:block border-t border-slate-100 dark:border-slate-800/80 bg-slate-50/70 dark:bg-slate-900/50">
        <div className="max-w-7xl mx-auto px-4 h-10 flex items-center justify-between gap-4 overflow-x-auto">
          <div className="flex items-center gap-5 text-xs font-medium text-slate-600 dark:text-slate-400">
            {secondaryCategories.map((cat) => (
              <a
                key={cat.id}
                href={`/category/${cat.slug}`}
                onClick={(e) => {
                  e.preventDefault();
                  onSelectCategory?.(cat.id);
                  navigateTo(`/category/${cat.slug}`);
                }}
                className={`hover:text-[var(--brand-accent)] dark:hover:text-rose-400 transition-colors whitespace-nowrap shrink-0 ${
                  activeCategory === cat.id ? 'text-[var(--brand-accent)] font-semibold' : ''
                }`}
              >
                {lang === 'en' ? cat.nameEn : cat.nameBn}
              </a>
            ))}
          </div>
          <div className="flex items-center gap-4 text-xs font-medium text-slate-600 dark:text-slate-400 shrink-0">
            {showClock && (
              <>
                <div
                  className="inline-flex items-center gap-2 text-slate-700 dark:text-slate-300 font-mono-tabular whitespace-nowrap shrink-0"
                  aria-label={t('বাংলাদেশ মান সময় ও তারিখ', 'Bangladesh Date & Time')}
                >
                  <Calendar className="w-3.5 h-3.5 text-[var(--brand-accent)]" aria-hidden="true" />
                  <span>{dateLabel}</span>
                  <span aria-hidden="true">·</span>
                  <Clock className="w-3.5 h-3.5 text-[var(--brand-primary)] dark:text-slate-400" aria-hidden="true" />
                  <span className="font-semibold text-[var(--brand-primary)] dark:text-white">{timeLabel}</span>
                </div>
                <span aria-hidden="true" className="text-slate-300 dark:text-slate-700">|</span>
              </>
            )}
            <a
              href="/about"
              onClick={(e) => {
                e.preventDefault();
                navigateTo('/about');
              }}
              className={`hover:text-[var(--brand-primary)] dark:hover:text-white whitespace-nowrap ${
                currentPath === '/about' ? 'text-[var(--brand-accent)] font-semibold' : ''
              }`}
            >
              {t('আমাদের সম্পর্কে', 'About Us')}
            </a>
            <a
              href="/sources"
              onClick={(e) => {
                e.preventDefault();
                navigateTo('/sources');
              }}
              className={`hover:text-[var(--brand-primary)] dark:hover:text-white whitespace-nowrap ${
                currentPath === '/sources' ? 'text-[var(--brand-accent)] font-semibold' : ''
              }`}
            >
              {t('সংবাদ সূত্র ডিরেক্টরি', 'Publisher Directory')}
            </a>
            <a
              href="/corrections"
              onClick={(e) => {
                e.preventDefault();
                navigateTo('/corrections');
              }}
              className={`hover:text-[var(--brand-primary)] dark:hover:text-white whitespace-nowrap ${
                currentPath === '/corrections' ? 'text-[var(--brand-accent)] font-semibold' : ''
              }`}
            >
              {t('সংশোধন ও অভিযোগ', 'Corrections & Claims')}
            </a>
          </div>
        </div>
      </div>

      {/* Compact Live Date & Time Sub-Strip (Mobile/Tablet) */}
      {showClock && (
        <div className="lg:hidden border-t border-slate-100 dark:border-slate-800/80 bg-slate-50/90 dark:bg-slate-900/60">
          <div className="max-w-7xl mx-auto px-3 h-7 flex items-center justify-between gap-2 text-[11px] font-mono-tabular text-slate-600 dark:text-slate-300">
            <span className="inline-flex items-center gap-1.5 truncate">
              <Calendar className="w-3 h-3 text-[var(--brand-accent)] shrink-0" aria-hidden="true" />
              <span className="truncate">{dateLabel}</span>
            </span>
            <span className="inline-flex items-center gap-1 font-semibold text-[var(--brand-primary)] dark:text-white whitespace-nowrap shrink-0">
              <Clock className="w-3 h-3 text-[var(--brand-accent)] shrink-0" aria-hidden="true" />
              <span>{timeLabel}</span>
            </span>
          </div>
        </div>
      )}

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="lg:hidden border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0B1120] px-4 py-4 max-h-[75vh] overflow-y-auto">
          <div className="grid grid-cols-2 gap-2 mb-4">
            <a
              href="/latest-news"
              onClick={(e) => {
                e.preventDefault();
                setMobileMenuOpen(false);
                navigateTo('/latest-news');
              }}
              className="px-3 py-2.5 text-sm font-semibold text-[var(--brand-accent)] bg-rose-50 dark:bg-rose-950/30 rounded-md"
            >
              {t('সর্বশেষ লাইভ ফিড', 'Latest Live Feed')}
            </a>
            {visibleCategories.map((cat) => (
              <a
                key={cat.id}
                href={cat.id === 'districts' ? '/districts' : `/category/${cat.slug}`}
                onClick={(e) => {
                  e.preventDefault();
                  setMobileMenuOpen(false);
                  if (cat.id === 'districts') {
                    navigateTo('/districts');
                  } else if (cat.id === 'latest') {
                    onSelectCategory?.('latest');
                    navigateTo('/');
                  } else {
                    onSelectCategory?.(cat.id);
                    navigateTo(`/category/${cat.slug}`);
                  }
                }}
                className="px-3 py-2.5 text-sm font-medium text-slate-800 dark:text-slate-200 bg-slate-50 dark:bg-slate-900 rounded-md hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                {lang === 'en' ? cat.nameEn : cat.nameBn}
              </a>
            ))}
          </div>
          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex flex-wrap gap-4 text-xs font-medium text-slate-600 dark:text-slate-400">
            <a
              href="/about"
              onClick={(e) => {
                e.preventDefault();
                setMobileMenuOpen(false);
                navigateTo('/about');
              }}
            >
              {t('আমাদের সম্পর্কে', 'About Us')}
            </a>
            <a
              href="/sources"
              onClick={(e) => {
                e.preventDefault();
                setMobileMenuOpen(false);
                navigateTo('/sources');
              }}
            >
              {t('সংবাদ সূত্র ডিরেক্টরি', 'Publisher Directory')}
            </a>
            <a
              href="/corrections"
              onClick={(e) => {
                e.preventDefault();
                setMobileMenuOpen(false);
                navigateTo('/corrections');
              }}
            >
              {t('সংশোধন', 'Corrections')}
            </a>
            <a
              href="/advertise"
              onClick={(e) => {
                e.preventDefault();
                setMobileMenuOpen(false);
                navigateTo('/advertise');
              }}
            >
              {t('বিজ্ঞাপন দিন', 'Advertise')}
            </a>
            <a
              href="/contact"
              onClick={(e) => {
                e.preventDefault();
                setMobileMenuOpen(false);
                navigateTo('/contact');
              }}
            >
              {t('যোগাযোগ', 'Contact')}
            </a>
            <a
              href="/admin/login"
              onClick={(e) => {
                e.preventDefault();
                setMobileMenuOpen(false);
                navigateTo('/admin/login');
              }}
              className="font-semibold text-[var(--brand-accent)]"
            >
              {t('অ্যাডমিন লগইন', 'Admin Login')}
            </a>
          </div>
        </div>
      )}
    </header>
  );
};
