import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, ExternalLink, Sparkles } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useLanguage } from '../contexts/LanguageContext';
import { selectCreativesForViewport } from '../shared/adHelpers';
import type { AdCampaignPublic } from '../types/news';
import { navigateTo, trackAdEvent, trackLinkClick } from '../utils/clientApi';

interface AdSlotBannerProps {
  placementId: string;
  ads: AdCampaignPublic[];
  compact?: boolean;
  previewCampaign?: AdCampaignPublic | null;
}

export const AdSlotBanner: React.FC<AdSlotBannerProps> = ({
  placementId,
  ads,
  compact = false,
  previewCampaign = null,
}) => {
  const { lang, t } = useLanguage();
  const trackedRef = useRef<string | null>(null);
  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth < 640 : false
  );
  const [activeIndex, setActiveIndex] = useState(0);

  const ad = previewCampaign || ads.find((a) => a.placement_id === placementId);

  useEffect(() => {
    const onResize = () => setIsMobile(window.innerWidth < 640);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => {
    if (!previewCampaign && ad && trackedRef.current !== ad.id) {
      trackedRef.current = ad.id;
      void trackAdEvent(ad.id, 'impression');
    }
  }, [ad, previewCampaign]);

  const creatives = useMemo(() => {
    if (!ad) return [];
    const list = selectCreativesForViewport(ad.creatives, isMobile);
    if (list.length > 0) return list;
    if (ad.banner_image_url) {
      return [
        {
          id: `${ad.id}_legacy`,
          url: ad.banner_image_url,
          sizePreset: 'responsive',
          width: 970,
          height: 250,
          device: 'all' as const,
          alt: ad.title,
        },
      ];
    }
    return [];
  }, [ad, isMobile]);

  useEffect(() => {
    setActiveIndex(0);
  }, [ad?.id, creatives.length]);

  useEffect(() => {
    if (creatives.length <= 1) return;
    const intervalMs = Math.max(2000, ad?.slide_interval_ms || 4500);
    const id = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % creatives.length);
    }, intervalMs);
    return () => window.clearInterval(id);
  }, [creatives.length, ad?.slide_interval_ms]);

  if (!ad) return null;

  const animStyle = ad.animation_style || 'fade_slide';
  const headline = lang === 'en' && ad.headline_en ? ad.headline_en : ad.headline_bn;
  const ctaLabel =
    lang === 'en'
      ? ad.cta_label_en || 'Learn More'
      : ad.cta_label_bn || 'বিস্তারিত দেখুন';
  const currentCreative = creatives[activeIndex % Math.max(1, creatives.length)] || null;

  const handleClick = (e: React.MouseEvent) => {
    if (!previewCampaign) {
      void trackAdEvent(ad.id, 'click');
      void trackLinkClick({ targetUrl: ad.target_url });
    }
    if (ad.target_url.startsWith('/')) {
      e.preventDefault();
      if (!previewCampaign) navigateTo(ad.target_url);
    }
  };

  const badgeText = ad.is_sponsored_content
    ? t('স্পন্সরড কনটেন্ট', 'Sponsored Content')
    : t('বিজ্ঞাপন', 'Advertisement');

  const motionProps =
    animStyle === 'flip_cards'
      ? {
          initial: { opacity: 0, rotateX: 12, scale: 0.98 },
          animate: { opacity: 1, rotateX: 0, scale: 1 },
          exit: { opacity: 0, rotateX: -12, scale: 0.98 },
          transition: { duration: 0.45, ease: [0.16, 1, 0.3, 1] as const },
        }
      : animStyle === 'ken_burns'
        ? {
            initial: { opacity: 0, scale: 1.03 },
            animate: { opacity: 1, scale: 1 },
            exit: { opacity: 0, scale: 0.98 },
            transition: { duration: 0.55, ease: [0.16, 1, 0.3, 1] as const },
          }
        : {
            initial: { opacity: 0, x: 18 },
            animate: { opacity: 1, x: 0 },
            exit: { opacity: 0, x: -18 },
            transition: { duration: 0.4, ease: [0.16, 1, 0.3, 1] as const },
          };

  return (
    <motion.aside
      aria-label={badgeText}
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
      className={`group relative overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs transition-shadow hover:shadow-md ${
        animStyle === 'pulse_glow' ? 'animate-ad-float' : ''
      } ${
        currentCreative
          ? 'bg-white dark:bg-slate-900'
          : 'bg-gradient-to-r from-[#0B192C] via-[#132642] to-[#1d1b38] text-white'
      }`}
    >
      {/* Subtle Shimmer Sweep Overlay */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 w-1/3 bg-gradient-to-r from-transparent via-white/10 to-transparent animate-ad-shimmer"
      />

      {currentCreative ? (
        <div className="relative">
          <a
            href={ad.target_url}
            onClick={handleClick}
            target={ad.target_url.startsWith('http') ? '_blank' : undefined}
            rel={ad.target_url.startsWith('http') ? 'noopener noreferrer sponsored' : undefined}
            className="block relative overflow-hidden"
          >
            <div
              className={`relative w-full overflow-hidden bg-slate-950 ${
                compact
                  ? 'h-[112px] sm:h-[132px]'
                  : placementId === 'homepage_sidebar_ad' || placementId === 'article_page_ad'
                    ? 'h-[230px] sm:h-[260px]'
                    : 'h-[180px] sm:h-[230px]'
              }`}
            >
              <AnimatePresence mode="wait">
                <motion.img
                  key={currentCreative.id}
                  src={currentCreative.url}
                  alt={currentCreative.alt || headline}
                  referrerPolicy="no-referrer"
                  {...motionProps}
                  className={`absolute inset-0 w-full h-full object-cover ${
                    animStyle === 'ken_burns' ? 'animate-ad-ken-burns' : ''
                  }`}
                />
              </AnimatePresence>

              {/* Editorial Scrim & Animated CTA Footer */}
              <div className="absolute inset-0 z-10 bg-gradient-to-t from-black/80 via-black/30 to-black/15 flex flex-col justify-between p-3.5 sm:p-5">
                <div className="flex items-center justify-between gap-2 text-[11px] text-white/95">
                  <span className="inline-flex items-center gap-1.5 font-semibold tracking-wide bg-black/55 backdrop-blur-xs px-2.5 py-0.5 rounded">
                    <Sparkles className="w-3 h-3 text-rose-400" aria-hidden="true" />
                    <span>{badgeText}</span>
                    <span aria-hidden="true">·</span>
                    <span>{ad.company_name}</span>
                  </span>
                  <span className="hidden sm:inline font-mono text-[10px] text-white/85 bg-black/50 px-2 py-0.5 rounded">
                    {currentCreative.width}×{currentCreative.height}
                  </span>
                </div>

                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2.5">
                  <p className="text-sm sm:text-lg font-bold text-white leading-snug line-clamp-2 max-w-2xl drop-shadow-xs">
                    {headline}
                  </p>
                  <span className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#C8102E] group-hover:bg-rose-600 rounded-md transition-transform group-hover:translate-x-0.5 whitespace-nowrap shrink-0 self-start sm:self-end shadow-sm">
                    <span>{ctaLabel}</span>
                    <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                  </span>
                </div>
              </div>
            </div>
          </a>

          {/* Multi-Creative Carousel Controls */}
          {creatives.length > 1 && (
            <>
              <button
                type="button"
                onClick={() => setActiveIndex((prev) => (prev - 1 + creatives.length) % creatives.length)}
                aria-label={t('পূর্ববর্তী বিজ্ঞাপন', 'Previous creative')}
                className="absolute left-2.5 top-1/2 -translate-y-1/2 z-20 w-7 h-7 rounded-full bg-black/55 hover:bg-black/80 text-white inline-flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setActiveIndex((prev) => (prev + 1) % creatives.length)}
                aria-label={t('পরবর্তী বিজ্ঞাপন', 'Next creative')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 z-20 w-7 h-7 rounded-full bg-black/55 hover:bg-black/80 text-white inline-flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
              <div className="absolute bottom-2 left-1/2 -translate-x-1/2 z-20 flex items-center gap-1.5">
                {creatives.map((cr, idx) => (
                  <button
                    key={cr.id}
                    type="button"
                    onClick={() => setActiveIndex(idx)}
                    aria-label={`Slide ${idx + 1}`}
                    className={`h-1.5 rounded-full transition-all ${
                      idx === activeIndex ? 'w-5 bg-[#C8102E]' : 'w-1.5 bg-white/60 hover:bg-white'
                    }`}
                  />
                ))}
              </div>
            </>
          )}
        </div>
      ) : (
        <div
          className={`relative flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
            compact ? 'px-4 py-3.5' : 'px-5 py-4 md:px-6 md:py-5'
          }`}
        >
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs text-slate-300 mb-1">
              <Sparkles className="w-3.5 h-3.5 text-rose-400 shrink-0" aria-hidden="true" />
              <span className="font-semibold text-white">{badgeText}</span>
              <span aria-hidden="true">·</span>
              <span className="truncate">{ad.company_name}</span>
            </div>
            <p className="text-sm sm:text-base font-semibold text-white leading-snug">
              {headline}
            </p>
          </div>
          <a
            href={ad.target_url}
            onClick={handleClick}
            target={ad.target_url.startsWith('http') ? '_blank' : undefined}
            rel={ad.target_url.startsWith('http') ? 'noopener noreferrer sponsored' : undefined}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#C8102E] hover:bg-rose-600 rounded-md transition-all group-hover:scale-[1.02] whitespace-nowrap shrink-0"
          >
            <span>{ctaLabel}</span>
            <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
          </a>
        </div>
      )}
    </motion.aside>
  );
};
