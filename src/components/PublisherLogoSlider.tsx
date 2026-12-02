import React, { useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Newspaper } from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';
import { PUBLISHER_TYPES } from '../shared/bangladeshData';
import type { Publisher } from '../types/news';
import { navigateTo } from '../utils/clientApi';

interface PublisherLogoSliderProps {
  publishers: Publisher[];
  settings?: Record<string, string>;
  previewMode?: boolean;
}

export const PublisherLogoSlider: React.FC<PublisherLogoSliderProps> = ({
  publishers,
  settings = {},
  previewMode = false,
}) => {
  const { lang, t, num } = useLanguage();
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const [brokenLogos, setBrokenLogos] = useState<Record<string, boolean>>({});

  const enabled = settings.logo_slider_enabled !== 'false';
  const pauseOnHover = settings.logo_slider_pause_hover !== 'false';
  const speedSec = Math.min(90, Math.max(15, Number(settings.logo_slider_speed || 38)));

  const typeLookup = useMemo(
    () =>
      new Map<string, string>(
        PUBLISHER_TYPES.map((pt) => [pt.id, lang === 'en' ? pt.nameEn : pt.nameBn])
      ),
    [lang]
  );

  // Only show active, visible, and working healthy publishers in the public carousel
  const activeWorking = useMemo(() => {
    return [...publishers]
      .filter(
        (p) =>
          p.is_active !== 0 &&
          p.logo_visible !== 0 &&
          p.connection_health === 'healthy'
      )
      .sort((a, b) => (a.logo_display_order ?? 100) - (b.logo_display_order ?? 100));
  }, [publishers]);

  if (!enabled && !previewMode) return null;
  if (activeWorking.length === 0) return null;

  const trackItems = activeWorking.length >= 4 ? [...activeWorking, ...activeWorking] : activeWorking;

  const nudgeScroll = (dir: -1 | 1) => {
    if (!scrollRef.current) return;
    scrollRef.current.scrollBy({ left: dir * 280, behavior: 'smooth' });
  };

  return (
    <section
      aria-label={t('সংযুক্ত বাংলাদেশি ও আন্তর্জাতিক সংবাদমাধ্যম', 'Connected Bangladeshi & International Publishers')}
      className="rounded-xl border border-slate-200 dark:border-slate-800 bg-gradient-to-b from-slate-50 to-white dark:from-slate-900 dark:to-slate-950 p-6 md:p-8"
    >
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-6">
        <div className="max-w-2xl">
          <p className="text-xs font-bold tracking-wide text-[#C8102E] dark:text-rose-400 mb-1.5">
            {t(
              `বিশ্বস্ত সংবাদ নেটওয়ার্ক · ${num(activeWorking.length)}টি সচল সংবাদমাধ্যম`,
              `Trusted News Network · ${num(activeWorking.length)} Active Publishers`
            )}
          </p>
          <h2 className="text-2xl md:text-3xl font-bold text-[#0B192C] dark:text-white headline-balance">
            {t('বাংলাদেশের সংবাদমাধ্যম, এখন এক প্ল্যাটফর্মে', 'Bangladeshi News Media, Now On One Platform')}
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1.5 leading-relaxed">
            {t(
              'দেশের বিভিন্ন বিশ্বস্ত সংবাদমাধ্যমের সর্বশেষ সংবাদ এক জায়গায় আবিষ্কার করুন NEXT NEWS BD-তে।',
              'Discover the latest news from trusted Bangladeshi and global media houses in one place on NEXT NEWS BD.'
            )}
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => nudgeScroll(-1)}
            aria-label={t('পূর্ববর্তী সংবাদমাধ্যম', 'Previous Publishers')}
            className="w-9 h-9 inline-flex items-center justify-center rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:border-[#C8102E] transition-colors"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => nudgeScroll(1)}
            aria-label={t('পরবর্তী সংবাদমাধ্যম', 'Next Publishers')}
            className="w-9 h-9 inline-flex items-center justify-center rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:border-[#C8102E] transition-colors"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
          {!previewMode && (
            <button
              type="button"
              onClick={() => navigateTo('/sources')}
              className="px-3.5 py-2 text-xs font-semibold text-white bg-[#0B192C] hover:bg-[#C8102E] rounded-md transition-colors whitespace-nowrap"
            >
              {t('সকল সূত্র দেখুন', 'View All Sources')}
            </button>
          )}
        </div>
      </div>

      {/* Horizontal Animated & Swipeable Official Publisher Logo Track */}
      <div
        ref={scrollRef}
        className={`relative overflow-x-auto no-scrollbar ${pauseOnHover ? 'logo-marquee-pause' : ''}`}
      >
        <div
          className={activeWorking.length >= 4 ? 'animate-logo-marquee gap-4 py-1' : 'flex flex-wrap gap-4 py-1'}
          style={{ '--marquee-duration': `${speedSec}s` } as React.CSSProperties}
        >
          {trackItems.map((pub, idx) => {
            const slug = pub.slug || pub.id;
            const showImg = Boolean(pub.logo_url && !brokenLogos[pub.id]);
            const typeLabel = typeLookup.get(pub.publisher_type || '') || t('সংবাদমাধ্যম', 'Publisher');
            const pubCount = pub.published_articles_count ?? pub.total_collected ?? 0;
            const displayName = lang === 'en' ? pub.name : pub.name_bn;

            return (
              <a
                key={`${pub.id}-${idx}`}
                href={`/publishers/${slug}`}
                onClick={(e) => {
                  e.preventDefault();
                  if (!previewMode) navigateTo(`/publishers/${slug}`);
                }}
                aria-label={`${displayName} — ${t('সংবাদ দেখুন', 'View news')}`}
                className="group w-56 sm:w-60 shrink-0 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex items-center gap-3.5 hover:border-[#C8102E] dark:hover:border-rose-500 hover:shadow-sm transition-all"
              >
                <div className="w-13 h-13 rounded-lg border border-slate-200 dark:border-slate-700 bg-white flex items-center justify-center shrink-0 overflow-hidden p-1.5 shadow-2xs">
                  {showImg ? (
                    <img
                      src={pub.logo_url!}
                      alt={pub.name}
                      decoding="async"
                      onError={() => setBrokenLogos((prev) => ({ ...prev, [pub.id]: true }))}
                      className="w-full h-full object-contain"
                    />
                  ) : (
                    <span className="font-display font-extrabold text-xs tracking-tight text-[#0B192C] group-hover:text-[#C8102E] transition-colors flex flex-col items-center">
                      <Newspaper className="w-3.5 h-3.5 text-[#C8102E] mb-0.5 opacity-80" aria-hidden="true" />
                      <span>{pub.logo_text}</span>
                    </span>
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  <div className="text-sm font-bold text-slate-900 dark:text-white truncate group-hover:text-[#C8102E] transition-colors">
                    {displayName}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                    {typeLabel}
                  </div>
                  <div className="text-[11px] font-mono-tabular text-slate-500 dark:text-slate-400 mt-0.5">
                    {num(pubCount)} {t('টি সংবাদ', 'articles')}
                  </div>
                </div>
              </a>
            );
          })}
        </div>
      </div>
    </section>
  );
};
