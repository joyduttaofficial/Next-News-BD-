import React, { useEffect, useState } from 'react';
import {
  Building2,
  CheckCircle2,
  ChevronDown,
  Clock,
  Cpu,
  ExternalLink,
  Globe2,
  HelpCircle,
  Languages,
  Layers,
  LayoutGrid,
  Mail,
  MapPin,
  Megaphone,
  Newspaper,
  Phone,
  Quote,
  Radio,
  Send,
  ShieldCheck,
  Sparkles,
  Star,
  UserCheck,
  Zap,
} from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';
import { AD_SIZE_PRESETS } from '../shared/adHelpers';
import { getPortraitCropClass } from '../shared/platformHelpers';
import type { PublicBootstrapData } from '../types/news';
import { getAnalyticsConsent, navigateTo, setAnalyticsConsent, trackLinkClick } from '../utils/clientApi';

interface InstitutionalPageProps {
  page:
    | 'sources'
    | 'corrections'
    | 'about'
    | 'editorial-policy'
    | 'privacy'
    | 'terms'
    | 'advertise'
    | 'contact';
  data: PublicBootstrapData;
}

export const InstitutionalPages: React.FC<InstitutionalPageProps> = ({ page, data }) => {
  const { lang, t, num, formatTime } = useLanguage();
  const [corrections, setCorrections] = useState<
    Array<{ id: string; publisher_name: string; request_type: string; details: string; status: string; created_at: string }>
  >([]);
  const [formState, setFormState] = useState({
    publisherName: '',
    requesterEmail: '',
    requestType: 'correction',
    articleId: '',
    details: '',
  });
  const [submitStatus, setSubmitStatus] = useState<string | null>(null);
  const [consent, setConsent] = useState(getAnalyticsConsent());
  const [brokenLogos, setBrokenLogos] = useState<Record<string, boolean>>({});

  // Advertisement Google-Form-Style Request State
  const [adMode, setAdMode] = useState<'direct' | 'google_form'>('direct');
  const [adSubmitting, setAdSubmitting] = useState(false);
  const [adError, setAdError] = useState<string | null>(null);
  const [adSuccess, setAdSuccess] = useState<{ id: string; emailNotified: boolean } | null>(null);
  const [adForm, setAdForm] = useState({
    companyName: '',
    contactName: '',
    contactEmail: '',
    phone: '',
    websiteUrl: '',
    placementId: 'homepage_hero_ad',
    preferredSize: '970x250',
    headline: '',
    durationDays: 30,
    budgetBdt: 25000,
    message: '',
  });
  const [faqLang, setFaqLang] = useState<'bn' | 'en'>(lang);
  const [openFaqIdx, setOpenFaqIdx] = useState<number | null>(0);
  const [sourceFilter, setSourceFilter] = useState<'all' | 'priority'>('all');

  const [contactForm, setContactForm] = useState({ name: '', email: '', subject: '', message: '' });
  const [contactSending, setContactSending] = useState(false);
  const [contactError, setContactError] = useState<string | null>(null);
  const [contactSuccessId, setContactSuccessId] = useState<string | null>(null);

  useEffect(() => {
    setFaqLang(lang);
  }, [lang]);

  useEffect(() => {
    if (page === 'corrections') {
      fetch('/api/corrections')
        .then((r) => r.json())
        .then((j) => setCorrections(j.corrections || []))
        .catch(() => {});
    }
  }, [page]);

  const handleCorrectionSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitStatus(null);
    const res = await fetch('/api/corrections', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(formState),
    });
    const json = await res.json();
    if (res.ok) {
      setSubmitStatus(
        t(`আবেদন সফলভাবে গৃহীত হয়েছে (ID: ${json.id})।`, `Request submitted successfully (ID: ${json.id}).`)
      );
      setFormState({ publisherName: '', requesterEmail: '', requestType: 'correction', articleId: '', details: '' });
      const refreshed = await fetch('/api/corrections').then((r) => r.json());
      setCorrections(refreshed.corrections || []);
    } else {
      setSubmitStatus(json.error || t('আবেদন জমা দেওয়া যায়নি।', 'Could not submit request.'));
    }
  };

  if (page === 'sources') {
    const sortedPublishers = [...data.publishers].sort(
      (a, b) => Number(b.is_priority || 0) - Number(a.is_priority || 0)
    );
    const priorityCount = sortedPublishers.filter((p) => Number(p.is_priority || 0) === 1).length;
    const filteredPubs =
      sourceFilter === 'priority'
        ? sortedPublishers.filter((p) => Number(p.is_priority || 0) === 1)
        : sortedPublishers;

    return (
      <main className="max-w-5xl mx-auto px-4 py-10 space-y-6">
        <div className="border-b border-slate-200 dark:border-slate-800 pb-4 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-2xl md:text-3xl font-bold text-slate-900 dark:text-white">
              {t('সংবাদ সূত্র ডিরেক্টরি ও প্রকাশক পার্টনারশিপ', 'Publisher Directory & Source Partnerships')}
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
              {t(
                'NEXT NEWS BD কেবল অনুমোদিত RSS/API ফিডের মাধ্যমে শিরোনাম, মেটাডাটা ও সংক্ষিপ্ত সারসংক্ষেপ সংগ্রহ করে এবং পাঠককে মূল প্রকাশকের ওয়েবসাইটে পাঠায়।',
                'NEXT NEWS BD aggregates headlines, metadata, and brief summaries via authorized RSS/API feeds and routes readers to original publisher websites.'
              )}
            </p>
          </div>
          <div className="inline-flex items-center rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900 p-1 text-xs font-semibold">
            <button
              type="button"
              onClick={() => setSourceFilter('all')}
              className={`px-3 py-1.5 rounded-md transition-colors cursor-pointer ${
                sourceFilter === 'all' ? 'bg-[var(--brand-primary)] text-white' : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              {t(`সকল (${num(sortedPublishers.length)})`, `All (${num(sortedPublishers.length)})`)}
            </button>
            <button
              type="button"
              onClick={() => setSourceFilter('priority')}
              className={`px-3 py-1.5 rounded-md transition-colors cursor-pointer inline-flex items-center gap-1 ${
                sourceFilter === 'priority' ? 'bg-[var(--brand-accent)] text-white' : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              <Star className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{t(`শীর্ষ ১০ (${num(priorityCount)})`, `Top 10 Priority (${num(priorityCount)})`)}</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredPubs.map((pub) => {
            const showLogo = Boolean(pub.logo_url && !brokenLogos[pub.id]);
            const displayName = lang === 'en' ? `${pub.name} (${pub.name_bn})` : `${pub.name_bn} (${pub.name})`;
            const isPriority = Number(pub.is_priority || 0) === 1;
            return (
              <div
                key={pub.id}
                className={`p-5 bg-white dark:bg-slate-900 border rounded-lg flex gap-4 items-start ${
                  isPriority
                    ? 'border-amber-300/80 dark:border-amber-800/60 shadow-xs'
                    : 'border-slate-200 dark:border-slate-800'
                }`}
              >
                <div className="w-12 h-12 rounded-lg border border-slate-200 dark:border-slate-700 bg-white flex items-center justify-center shrink-0 overflow-hidden p-1.5">
                  {showLogo ? (
                    <img
                      src={pub.logo_url!}
                      alt={pub.name}
                      loading="lazy"
                      onError={() => setBrokenLogos((prev) => ({ ...prev, [pub.id]: true }))}
                      className="w-full h-full object-contain"
                    />
                  ) : (
                    <Newspaper className="w-5 h-5 text-[var(--brand-accent)]" aria-hidden="true" />
                  )}
                </div>
                <div className="min-w-0 flex-1 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <h2 className="text-base font-bold text-slate-900 dark:text-white truncate">
                        {displayName}
                      </h2>
                      {isPriority && (
                        <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 text-[10px] font-bold shrink-0">
                          <Star className="w-2.5 h-2.5 fill-current" aria-hidden="true" />
                          <span>{t('শীর্ষ', 'Top 10')}</span>
                        </span>
                      )}
                    </div>
                    <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 shrink-0">
                      {pub.connection_health === 'healthy' ? t('সচল ফিড', 'Healthy') : pub.connection_health}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-400 tabular-nums">
                    {t('ভাষা:', 'Language:')}{' '}
                    {pub.language === 'bn' ? t('বাংলা', 'Bangla') : t('ইংরেজি', 'English')} ·{' '}
                    {t('নীতি:', 'Policy:')} {pub.license_mode} ·{' '}
                    {t('সংগৃহীত:', 'Collected:')} {num(pub.published_articles_count ?? pub.total_collected)}{t('টি', '')}
                  </p>
                  {pub.license_notes && (
                    <p className="text-xs text-slate-500 dark:text-slate-400">{pub.license_notes}</p>
                  )}
                  <div className="flex flex-wrap items-center gap-4 pt-1">
                    <a
                      href={`/publishers/${pub.slug || pub.id}`}
                      onClick={(e) => {
                        e.preventDefault();
                        navigateTo(`/publishers/${pub.slug || pub.id}`);
                      }}
                      className="text-xs font-bold text-[var(--brand-primary)] dark:text-slate-200 hover:text-[var(--brand-accent)] underline"
                    >
                      {t('সংবাদ পাতা দেখুন →', 'View Publisher Feed →')}
                    </a>
                    <a
                      href={pub.website_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() =>
                        trackLinkClick({
                          targetUrl: pub.website_url,
                          publisherId: pub.id,
                        })
                      }
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--brand-accent)] hover:underline"
                    >
                      <span>{t('মূল ওয়েবসাইট ভিজিট করুন', 'Visit Original Site')}</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </main>
    );
  }

  if (page === 'corrections') {
    return (
      <main className="max-w-4xl mx-auto px-4 py-10 space-y-8">
        <div className="border-b border-slate-200 dark:border-slate-800 pb-4">
          <h1 className="text-2xl md:text-3xl font-bold text-slate-900 dark:text-white">
            {t('সংশোধন, হালনাগাদ ও প্রকাশক অপসারণ (Takedown) আবেদন', 'Corrections, Updates & Publisher Takedown Requests')}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            {t(
              'কোনো প্রকাশক বা পাঠক তথ্যের সংশোধন কিংবা কপিরাইট-সংক্রান্ত অপসারণের অনুরোধ করতে চাইলে নিচের ফর্মটি পূরণ করুন।',
              'Publishers or readers can use this form to request factual corrections, attribution updates, or copyright takedowns.'
            )}
          </p>
        </div>

        <form
          onSubmit={handleCorrectionSubmit}
          className="p-6 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg space-y-4"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="corr-pub" className="block text-xs font-semibold mb-1">
                {t('প্রকাশক / আবেদনকারীর নাম *', 'Publisher / Requester Name *')}
              </label>
              <input
                id="corr-pub"
                required
                value={formState.publisherName}
                onChange={(e) => setFormState({ ...formState, publisherName: e.target.value })}
                className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded"
              />
            </div>
            <div>
              <label htmlFor="corr-email" className="block text-xs font-semibold mb-1">
                {t('যোগাযোগের ইমেইল *', 'Contact Email *')}
              </label>
              <input
                id="corr-email"
                type="email"
                required
                value={formState.requesterEmail}
                onChange={(e) => setFormState({ ...formState, requesterEmail: e.target.value })}
                className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="corr-type" className="block text-xs font-semibold mb-1">
                {t('আবেদনের ধরন', 'Request Type')}
              </label>
              <select
                id="corr-type"
                value={formState.requestType}
                onChange={(e) => setFormState({ ...formState, requestType: e.target.value })}
                className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded"
              >
                <option value="correction">{t('তথ্য সংশোধন (Factual Correction)', 'Factual Correction')}</option>
                <option value="takedown">{t('প্রকাশক অপসারণ (Publisher Takedown)', 'Publisher Takedown')}</option>
                <option value="attribution">{t('সূত্র স্বীকৃতি হালনাগাদ', 'Attribution Update')}</option>
              </select>
            </div>
            <div>
              <label htmlFor="corr-art" className="block text-xs font-semibold mb-1">
                {t('প্রতিবেদন আইডি (ঐচ্ছিক)', 'Article ID (Optional)')}
              </label>
              <input
                id="corr-art"
                value={formState.articleId}
                onChange={(e) => setFormState({ ...formState, articleId: e.target.value })}
                placeholder={t('যেমন: art_lead_dhaka_metro', 'e.g. art_lead_dhaka_metro')}
                className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded"
              />
            </div>
          </div>

          <div>
            <label htmlFor="corr-details" className="block text-xs font-semibold mb-1">
              {t('বিস্তারিত বিবরণ *', 'Details *')}
            </label>
            <textarea
              id="corr-details"
              required
              rows={4}
              value={formState.details}
              onChange={(e) => setFormState({ ...formState, details: e.target.value })}
              className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded"
            />
          </div>

          <button
            type="submit"
            className="px-5 py-2.5 text-sm font-semibold text-white bg-[#0B192C] hover:bg-[#C8102E] rounded-md transition-colors"
          >
            {t('আবেদন জমা দিন', 'Submit Request')}
          </button>

          {submitStatus && (
            <p className="text-sm font-medium text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4" />
              <span>{submitStatus}</span>
            </p>
          )}
        </form>

        <section>
          <h2 className="text-lg font-bold mb-3">{t('সাম্প্রতিক সংশোধন ও আবেদন তালিকা', 'Recent Correction Requests')}</h2>
          {corrections.length === 0 ? (
            <p className="text-sm text-slate-500">{t('এখনো কোনো সংশোধন আবেদন জমা পড়েনি।', 'No correction requests submitted yet.')}</p>
          ) : (
            <div className="space-y-3">
              {corrections.map((c) => (
                <div key={c.id} className="p-4 border border-slate-200 dark:border-slate-800 rounded-lg text-sm">
                  <div className="flex items-center justify-between text-xs text-slate-500 mb-1">
                    <span className="font-bold text-slate-800 dark:text-slate-200">
                      {c.publisher_name} · {c.request_type}
                    </span>
                    <span>
                      {t('অবস্থা:', 'Status:')} {c.status} · {formatTime(c.created_at, 'short')}
                    </span>
                  </div>
                  <p className="text-slate-700 dark:text-slate-300">{c.details}</p>
                </div>
              ))}
            </div>
          )}
        </section>
      </main>
    );
  }

  if (page === 'advertise') {
    const rawGoogleFormUrl = String(data.settings?.ad_google_form_url || '').trim();
    const hasGoogleForm = /^https:\/\/docs\.google\.com\/forms\/.+/i.test(rawGoogleFormUrl) || /^https:\/\/forms\.gle\/.+/i.test(rawGoogleFormUrl);
    const embedGoogleFormUrl =
      rawGoogleFormUrl.includes('docs.google.com/forms') && !rawGoogleFormUrl.includes('embedded=true')
        ? `${rawGoogleFormUrl}${rawGoogleFormUrl.includes('?') ? '&' : '?'}embedded=true`
        : rawGoogleFormUrl;

    const placementOptions = [
      { id: 'homepage_hero_ad', label: t('হোমপেজ হিরো বিলবোর্ড (৯৭০×২৫০)', 'Homepage Hero Billboard (970×250)') },
      { id: 'top_header_banner', label: t('টপ লিডারবোর্ড ব্যানার (৭২৮×৯০)', 'Top Leaderboard Banner (728×90)') },
      { id: 'homepage_sidebar_ad', label: t('হোমপেজ সাইডবার স্পটলাইট (৩০০×২৫০)', 'Homepage Sidebar Spotlight (300×250)') },
      { id: 'between_news_cards', label: t('নিউজ কার্ডের মাঝে নেটিভ অ্যাড (১২০০×৬২৮)', 'In-Feed Native Sponsored Card (1200×628)') },
      { id: 'article_page_ad', label: t('সংবাদ বিস্তারিত পাতা (৩০০×২৫০)', 'Article Detail Page Slot (300×250)') },
      { id: 'category_page_banner', label: t('বিভাগীয় ও ৬৪ জেলা পাতা (৭২৮×৯০)', 'Category & District Banner (728×90)') },
      { id: 'footer_advertisement', label: t('ফুটার ওয়াইড ব্যানার (৯৭০×৯০)', 'Footer Wide Leaderboard (970×90)') },
    ];

    const handleAdInquirySubmit = async (e: React.FormEvent) => {
      e.preventDefault();
      setAdSubmitting(true);
      setAdError(null);
      setAdSuccess(null);
      try {
        const res = await fetch('/api/ads/inquiries', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(adForm),
        });
        const json = await res.json();
        if (!res.ok) {
          throw new Error(json.error || t('বিজ্ঞাপন আবেদন জমা দেওয়া যায়নি।', 'Failed to submit ad inquiry.'));
        }
        setAdSuccess({ id: json.id, emailNotified: Boolean(json.emailNotified) });
        setAdForm({
          companyName: '',
          contactName: '',
          contactEmail: '',
          phone: '',
          websiteUrl: '',
          placementId: 'homepage_hero_ad',
          preferredSize: '970x250',
          headline: '',
          durationDays: 30,
          budgetBdt: 25000,
          message: '',
        });
      } catch (err) {
        setAdError(err instanceof Error ? err.message : t('একটি ত্রুটি হয়েছে।', 'Something went wrong.'));
      } finally {
        setAdSubmitting(false);
      }
    };

    return (
      <main className="max-w-5xl mx-auto px-4 py-8 sm:py-10 space-y-8">
        {/* Modern Editorial Header */}
        <section className="rounded-xl bg-gradient-to-br from-[#0B192C] via-[#132642] to-[#1e1b3a] text-white p-6 sm:p-8 shadow-sm border border-slate-800 space-y-4">
          <div className="inline-flex items-center gap-2 text-xs font-semibold text-rose-300 tracking-wide">
            <Megaphone className="w-4 h-4 text-[#C8102E]" aria-hidden="true" />
            <span>{t('NEXT NEWS BD কমার্শিয়াল ও স্পন্সরশিপ ডেস্ক', 'NEXT NEWS BD Commercial & Sponsorship Desk')}</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold leading-tight">
            {t('বিজ্ঞাপন বুকিং ও অ্যানিমেটেড ক্যাম্পেইন আবেদন ফর্ম', 'Advertisement Booking & Animated Campaign Request Form')}
          </h1>
          <p className="text-sm text-slate-300 max-w-3xl leading-relaxed">
            {t(
              'বাংলাদেশের ৬৪ জেলার সচেতন পাঠকদের সামনে আপনার ব্র্যান্ড উপস্থাপন করুন। নিচের ফর্মটি পূরণ করলে সরাসরি আমাদের এড সেটআপ ডেস্কে ইমেইল ও ড্যাশবোর্ড নোটিফিকেশন পৌঁছে যাবে এবং সুপার অ্যাডমিন আপনার নির্ধারিত সাইজ অনুযায়ী অ্যানিমেটেড বিজ্ঞাপন সক্রিয় করবেন।',
              'Showcase your brand across 64 districts of Bangladesh. Completing this structured form dispatches an email and Super Admin dashboard notification so our team can set up and animate your size-matched ad campaign.'
            )}
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 text-xs">
            <div className="flex items-center gap-2.5 bg-white/10 rounded-lg px-3.5 py-2.5">
              <Mail className="w-4 h-4 text-rose-400 shrink-0" aria-hidden="true" />
              <span>{t('তাৎক্ষণিক ইমেইল নোটিফিকেশন', 'Instant Email Dispatch to Ad Team')}</span>
            </div>
            <div className="flex items-center gap-2.5 bg-white/10 rounded-lg px-3.5 py-2.5">
              <Sparkles className="w-4 h-4 text-amber-300 shrink-0" aria-hidden="true" />
              <span>{t('অ্যানিমেটেড মাল্টি-ক্রিয়েটিভ সাপোর্ট', 'Animated Multi-Creative Banners')}</span>
            </div>
            <div className="flex items-center gap-2.5 bg-white/10 rounded-lg px-3.5 py-2.5">
              <Clock className="w-4 h-4 text-emerald-300 shrink-0" aria-hidden="true" />
              <span>{t('ডেস্কটপ ও মোবাইল সাইজ অপ্টিমাইজড', 'Desktop & Mobile Responsive Sizing')}</span>
            </div>
          </div>
        </section>

        {/* Ad Size Guide Cards */}
        <section aria-label={t('বিজ্ঞাপনের সাইজ নির্দেশিকা', 'Ad Banner Size Specifications')} className="space-y-3">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900 dark:text-white">
            <LayoutGrid className="w-4 h-4 text-[#C8102E]" aria-hidden="true" />
            <h2>{t('সমর্থিত বিজ্ঞাপন ছবির সাইজ (ডেস্কটপ ও মোবাইল)', 'Supported Ad Creative Sizes (Desktop & Mobile)')}</h2>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
            {AD_SIZE_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => setAdForm((prev) => ({ ...prev, preferredSize: preset.id }))}
                className={`text-left p-3 rounded-lg border transition-all cursor-pointer ${
                  adForm.preferredSize === preset.id
                    ? 'border-[#C8102E] bg-rose-50/70 dark:bg-rose-950/30 shadow-xs'
                    : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-300'
                }`}
              >
                <div className="font-mono-tabular text-xs font-bold text-[#0B192C] dark:text-white">
                  {preset.width}×{preset.height}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 line-clamp-2">
                  {lang === 'en' ? preset.labelEn.replace(`${preset.width}×${preset.height} `, '') : preset.labelBn}
                </div>
              </button>
            ))}
          </div>
        </section>

        {/* Optional Embedded Google Form Toggle if Super Admin configured a URL */}
        {hasGoogleForm && (
          <div className="flex flex-wrap items-center justify-between gap-3 p-3 bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setAdMode('direct')}
                className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors ${
                  adMode === 'direct' ? 'bg-[#0B192C] text-white' : 'text-slate-700 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-800'
                }`}
              >
                {t('ডিরেক্ট ইন্টিগ্রেটেড ফর্ম', 'Integrated Booking Form')}
              </button>
              <button
                type="button"
                onClick={() => setAdMode('google_form')}
                className={`px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors ${
                  adMode === 'google_form' ? 'bg-[#0B192C] text-white' : 'text-slate-700 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-800'
                }`}
              >
                {t('এক্সটার্নাল গুগল ফর্ম', 'External Google Form')}
              </button>
            </div>
            <a
              href={rawGoogleFormUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#C8102E] hover:underline"
            >
              <span>{t('নতুন ট্যাবে গুগল ফর্ম খুলুন', 'Open Google Form in New Tab')}</span>
              <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
            </a>
          </div>
        )}

        {hasGoogleForm && adMode === 'google_form' ? (
          <div className="rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
            <iframe
              title={t('গুগল বিজ্ঞাপন ফর্ম', 'Google Advertisement Form')}
              src={embedGoogleFormUrl}
              className="w-full h-[780px] border-0"
            />
          </div>
        ) : (
          /* Google-Form-Style Card-Based Form */
          <form onSubmit={handleAdInquirySubmit} className="max-w-3xl mx-auto space-y-4">
            {/* Top Google-Form Accent Card */}
            <div className="rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs">
              <div className="h-2.5 bg-gradient-to-r from-[#0B192C] via-[#C8102E] to-[#0B192C]" />
              <div className="p-6 space-y-2">
                <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                  {t('বিজ্ঞাপন সেটআপ অনুরোধ ফর্ম', 'Advertisement Setup Request Form')}
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  {t(
                    'তারকাচিহ্ন (*) দেওয়া ঘরগুলো আবশ্যক। ফর্ম সাবমিট করার পর আমাদের এডমিন টিমের কাছে ইমেইল চলে যাবে।',
                    'Fields marked with (*) are required. Submitting dispatches a direct request email to our Super Admin setup desk.'
                  )}
                </p>
              </div>
            </div>

            {adSuccess && (
              <div
                role="status"
                className="p-5 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200 space-y-1.5"
              >
                <div className="flex items-center gap-2 font-bold text-sm">
                  <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <span>
                    {t(
                      `আপনার বিজ্ঞাপন আবেদন সফলভাবে জমা হয়েছে (আবেদন আইডি: ${adSuccess.id})!`,
                      `Your advertisement request has been submitted (Reference ID: ${adSuccess.id})!`
                    )}
                  </span>
                </div>
                <p className="text-xs pl-7">
                  {adSuccess.emailNotified
                    ? t(
                        'আমাদের সুপার অ্যাডমিন ইমেইল ও ড্যাশবোর্ডে তাৎক্ষণিক নোটিফিকেশন পাঠানো হয়েছে। শীঘ্রই আপনার সাথে যোগাযোগ করা হবে।',
                        'An instant email notification and Super Admin dashboard alert have been dispatched. Our team will set up your campaign shortly.'
                      )
                    : t(
                        'আপনার আবেদনটি সুপার অ্যাডমিন ইনবক্সে সংরক্ষিত হয়েছে ও দ্রুত এড সেটআপের জন্য প্রেরিত হয়েছে।',
                        'Your inquiry has been logged in the Super Admin ad setup queue for prompt review and activation.'
                      )}
                </p>
              </div>
            )}

            {adError && (
              <div role="alert" className="p-4 rounded-xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200 text-xs font-medium">
                {adError}
              </div>
            )}

            {/* Question Card 1: Company & Contact Name */}
            <div className="p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="ad-company" className="block text-xs font-bold text-slate-800 dark:text-slate-200 mb-1.5">
                    {t('প্রতিষ্ঠান / ব্র্যান্ডের নাম *', 'Company / Brand Name *')}
                  </label>
                  <input
                    id="ad-company"
                    required
                    value={adForm.companyName}
                    onChange={(e) => setAdForm({ ...adForm, companyName: e.target.value })}
                    placeholder={t('যেমন: বাংলাটেক সলিউশনস লি.', 'e.g. BanglaTech Solutions Ltd.')}
                    className="w-full px-3.5 py-2.5 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:border-[#C8102E]"
                  />
                </div>
                <div>
                  <label htmlFor="ad-contact-name" className="block text-xs font-bold text-slate-800 dark:text-slate-200 mb-1.5">
                    {t('যোগাযোগকারীর নাম *', 'Contact Person Name *')}
                  </label>
                  <input
                    id="ad-contact-name"
                    required
                    value={adForm.contactName}
                    onChange={(e) => setAdForm({ ...adForm, contactName: e.target.value })}
                    placeholder={t('আপনার পূর্ণ নাম', 'Your full name')}
                    className="w-full px-3.5 py-2.5 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:border-[#C8102E]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label htmlFor="ad-email" className="block text-xs font-bold text-slate-800 dark:text-slate-200 mb-1.5">
                    {t('ইমেইল ঠিকানা *', 'Email Address *')}
                  </label>
                  <input
                    id="ad-email"
                    type="email"
                    required
                    value={adForm.contactEmail}
                    onChange={(e) => setAdForm({ ...adForm, contactEmail: e.target.value })}
                    placeholder="marketing@company.com"
                    className="w-full px-3.5 py-2.5 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:border-[#C8102E]"
                  />
                </div>
                <div>
                  <label htmlFor="ad-phone" className="block text-xs font-bold text-slate-800 dark:text-slate-200 mb-1.5">
                    {t('মোবাইল / হোয়াটসঅ্যাপ নম্বর', 'Phone / WhatsApp Number')}
                  </label>
                  <input
                    id="ad-phone"
                    value={adForm.phone}
                    onChange={(e) => setAdForm({ ...adForm, phone: e.target.value })}
                    placeholder="+880 1XXX-XXXXXX"
                    className="w-full px-3.5 py-2.5 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:border-[#C8102E]"
                  />
                </div>
                <div>
                  <label htmlFor="ad-website" className="block text-xs font-bold text-slate-800 dark:text-slate-200 mb-1.5">
                    {t('টার্গেট ল্যান্ডিং পেজ URL', 'Landing Page URL')}
                  </label>
                  <input
                    id="ad-website"
                    type="url"
                    value={adForm.websiteUrl}
                    onChange={(e) => setAdForm({ ...adForm, websiteUrl: e.target.value })}
                    placeholder="https://example.com"
                    className="w-full px-3.5 py-2.5 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:border-[#C8102E]"
                  />
                </div>
              </div>
            </div>

            {/* Question Card 2: Placement, Size, Duration & Budget */}
            <div className="p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="ad-placement" className="block text-xs font-bold text-slate-800 dark:text-slate-200 mb-1.5">
                    {t('বিজ্ঞাপনের পজিশন নির্বাচন করুন *', 'Select Ad Placement Slot *')}
                  </label>
                  <select
                    id="ad-placement"
                    value={adForm.placementId}
                    onChange={(e) => setAdForm({ ...adForm, placementId: e.target.value })}
                    className="w-full px-3.5 py-2.5 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:border-[#C8102E]"
                  >
                    {placementOptions.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="ad-size" className="block text-xs font-bold text-slate-800 dark:text-slate-200 mb-1.5">
                    {t('পছন্দের ব্যানার সাইজ *', 'Preferred Banner Size *')}
                  </label>
                  <select
                    id="ad-size"
                    value={adForm.preferredSize}
                    onChange={(e) => setAdForm({ ...adForm, preferredSize: e.target.value })}
                    className="w-full px-3.5 py-2.5 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:border-[#C8102E]"
                  >
                    {AD_SIZE_PRESETS.map((p) => (
                      <option key={p.id} value={p.id}>
                        {lang === 'en' ? p.labelEn : p.labelBn}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="sm:col-span-1">
                  <label htmlFor="ad-duration" className="block text-xs font-bold text-slate-800 dark:text-slate-200 mb-1.5">
                    {t('মেয়াদ (দিন)', 'Campaign Duration (Days)')}
                  </label>
                  <input
                    id="ad-duration"
                    type="number"
                    min={1}
                    max={365}
                    value={adForm.durationDays}
                    onChange={(e) => setAdForm({ ...adForm, durationDays: Number(e.target.value) })}
                    className="w-full px-3.5 py-2.5 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:border-[#C8102E]"
                  />
                </div>
                <div className="sm:col-span-1">
                  <label htmlFor="ad-budget" className="block text-xs font-bold text-slate-800 dark:text-slate-200 mb-1.5">
                    {t('আনুমানিক বাজেট (BDT)', 'Estimated Budget (BDT)')}
                  </label>
                  <input
                    id="ad-budget"
                    type="number"
                    min={0}
                    step={500}
                    value={adForm.budgetBdt}
                    onChange={(e) => setAdForm({ ...adForm, budgetBdt: Number(e.target.value) })}
                    className="w-full px-3.5 py-2.5 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:border-[#C8102E]"
                  />
                </div>
                <div className="sm:col-span-1">
                  <label htmlFor="ad-headline" className="block text-xs font-bold text-slate-800 dark:text-slate-200 mb-1.5">
                    {t('বিজ্ঞাপনের শিরোনাম', 'Proposed Headline')}
                  </label>
                  <input
                    id="ad-headline"
                    value={adForm.headline}
                    onChange={(e) => setAdForm({ ...adForm, headline: e.target.value })}
                    placeholder={t('সংক্ষিপ্ত ক্যাম্পেইন শিরোনাম', 'Short campaign headline')}
                    className="w-full px-3.5 py-2.5 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:border-[#C8102E]"
                  />
                </div>
              </div>
            </div>

            {/* Question Card 3: Details & Submit */}
            <div className="p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-xs space-y-4">
              <div>
                <label htmlFor="ad-message" className="block text-xs font-bold text-slate-800 dark:text-slate-200 mb-1.5">
                  {t('ক্যাম্পেইনের বিস্তারিত ও ছবি/অ্যানিমেশন চাহিদা *', 'Campaign Details & Creative Notes *')}
                </label>
                <textarea
                  id="ad-message"
                  required
                  rows={4}
                  value={adForm.message}
                  onChange={(e) => setAdForm({ ...adForm, message: e.target.value })}
                  placeholder={t(
                    'আপনি কোন তারিখে বিজ্ঞাপন শুরু করতে চান, কয়টি ব্যানার স্লাইড থাকবে এবং কোন ধরনের অ্যানিমেশন পছন্দ তা লিখুন...',
                    'Describe your preferred launch date, number of creative slides, target districts/categories, and campaign goals...'
                  )}
                  className="w-full px-3.5 py-2.5 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg focus:outline-none focus:border-[#C8102E]"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  {t(
                    'সাবমিট করার পর সুপার অ্যাডমিন আপনার বিজ্ঞাপন যাচাই করে সেটআপ করবেন।',
                    'Submitted requests route straight to the Super Admin Ad Setup Desk.'
                  )}
                </span>
                <button
                  type="submit"
                  disabled={adSubmitting}
                  className="inline-flex items-center gap-2 px-6 py-2.5 text-sm font-bold text-white bg-[#C8102E] hover:bg-[#0B192C] rounded-lg transition-colors disabled:opacity-60 cursor-pointer"
                >
                  <Send className="w-4 h-4" aria-hidden="true" />
                  <span>
                    {adSubmitting
                      ? t('পাঠানো হচ্ছে...', 'Submitting...')
                      : t('বিজ্ঞাপন আবেদন পাঠান', 'Submit Ad Request')}
                  </span>
                </button>
              </div>
            </div>
          </form>
        )}
      </main>
    );
  }

  if (page === 'about') {
    const differentiators = [
      {
        icon: <Newspaper className="w-5 h-5 text-[#C8102E]" aria-hidden="true" />,
        title: t('১. ২৩+ বিশ্বস্ত সংবাদমাধ্যমের একত্রীকরণ', '1. 23+ Trusted News Publishers Unified'),
        body: t(
          'আমরা দেশের প্রথম সারির ২৩টিরও বেশি প্রতিষ্ঠিত ও যাচাইকৃত সংবাদমাধ্যমের খবর রিয়েল-টাইমে সংগ্রহ করে একটি সুশৃঙ্খল ফিডে উপস্থাপন করি। ফলে একই সংবাদের বহুমাত্রিক বিশ্লেষণ পাঠক এক জায়গাতেই পান।',
          'We aggregate real-time reporting from over 23+ established and verified media organizations into one structured feed, giving readers multi-angle perspectives in a single place.'
        ),
      },
      {
        icon: <MapPin className="w-5 h-5 text-[#C8102E]" aria-hidden="true" />,
        title: t('২. ৬৪ জেলার হাইপার-লোকাল সংবাদ', '2. 64-District Hyper-Local Coverage'),
        body: t(
          'রাজধানী কিংবা বড় শহরের পাশাপাশি দেশের প্রান্তিক পর্যায়ের খবরকেও আমরা সমান গুরুত্ব দিই। আমাদের বিশেষ ডেটা-ম্যাপিং প্রযুক্তির মাধ্যমে বাংলাদেশের ৬৪ জেলার সর্বশেষ খবর মুহূর্তেই খুঁজে পাওয়া সম্ভব।',
          'Alongside national capitals and major cities, we prioritize regional reporting across every corner of Bangladesh through dedicated 64-district geo-mapping.'
        ),
      },
      {
        icon: <ShieldCheck className="w-5 h-5 text-[#C8102E]" aria-hidden="true" />,
        title: t('৩. গুজবমুক্ত ও যাচাইকৃত সূত্র ডিরেক্টরি', '3. Rumor-Free Verified Source Directory'),
        body: t(
          'অপতথ্য বা গুজব রোধে আমাদের রয়েছে নিজস্ব ‘সংবাদ সূত্র ডিরেক্টরি’ এবং ‘সংশোধন ও অভিযোগ’ ব্যবস্থা। প্রতিটি সংবাদের মূল উৎস (Source) এবং প্রকাশের সঠিক সময় স্বচ্ছভাবে উল্লেখ থাকে।',
          'To counter misinformation, every story displays its original verified publisher and exact timestamp, backed by our Publisher Directory and Corrections & Takedown desk.'
        ),
      },
      {
        icon: <Layers className="w-5 h-5 text-[#C8102E]" aria-hidden="true" />,
        title: t('৪. সময়ানুক্রমিক ও ক্যাটাগরিভিত্তিক স্মার্ট ফিড', '4. Chronological & Category-Based Smart Feeds'),
        body: t(
          'বাংলাদেশ, রাজনীতি, অর্থনীতি, আন্তর্জাতিক, খেলাধুলা, প্রযুক্তি, বিনোদন ও স্বাস্থ্যসহ ১২টি বিশেষ বিভাগে সাজানো রয়েছে আমাদের সংবাদ প্রবাহ, যা পাঠককে নির্বিঘ্ন পাঠাভ্যাস দেয়।',
          'Structured across 12 curated categories—including Bangladesh, Politics, Economy, World, Sports, Technology, Entertainment, and Health—for effortless reading.'
        ),
      },
      {
        icon: <Languages className="w-5 h-5 text-[#C8102E]" aria-hidden="true" />,
        title: t('৫. বাংলা ও ইংরেজি—দ্বিভাষিক সুবিধা', '5. One-Click Bilingual Experience (BN & EN)'),
        body: t(
          'দেশি ও প্রবাসী পাঠকদের সুবিধার্থে এক ক্লিকেই বাংলা ও ইংরেজি—উভয় ভাষায় সংবাদ পড়ার আধুনিক ইন্টারফেস যুক্ত করা হয়েছে।',
          'Designed for both local and diaspora readers with seamless one-click switching between Bangla and English across the platform.'
        ),
      },
      {
        icon: <Zap className="w-5 h-5 text-[#C8102E]" aria-hidden="true" />,
        title: t('৬. বিজ্ঞাপনের ভিড়মুক্ত ও দ্রুতগতির অভিজ্ঞতা', '6. Clutter-Free & Ultra-Fast Experience'),
        body: t(
          'অপ্রয়োজনীয় পপ-আপ বা ভারী লোডিং ছাড়াই অত্যন্ত হালকা (Lightweight) এবং দ্রুতগতির ইউজার ইন্টারফেস (UI) তৈরি করা হয়েছে, যা মোবাইল ও ডেস্কটপে সমানভাবে কাজ করে।',
          'Built without intrusive pop-ups or heavy bloat, delivering a lightweight, responsive interface that loads fast on both mobile and desktop.'
        ),
      },
    ];

    const architectureSteps = [
      {
        numLabel: t('১', '01'),
        icon: <Radio className="w-4 h-4 text-[#C8102E]" aria-hidden="true" />,
        title: t('রিয়েল-টাইম ডেটা ক্রলিং', 'Real-Time Feed Collection'),
        desc: t(
          'প্রতি মুহূর্তে ২০+ সচল ও যাচাইকৃত সংবাদ উৎস থেকে সর্বশেষ শিরোনাম ও তথ্য সংগ্রহ করা।',
          'Continuously ingesting verified headlines and metadata from 20+ active authorized news feeds.'
        ),
      },
      {
        numLabel: t('২', '02'),
        icon: <Sparkles className="w-4 h-4 text-[#C8102E]" aria-hidden="true" />,
        title: t('স্মার্ট ফিল্টারিং ও ডুপ্লিকেশন রোধ', 'Smart Filtering & Deduplication'),
        desc: t(
          'একই খবর বারবার না দেখিয়ে প্রাসঙ্গিক ও গুরুত্বপূর্ণ সংবাদগুলোকে অগ্রাধিকার দেওয়া।',
          'Clustering related reports from multiple publishers so readers see diverse angles without repetitive clutter.'
        ),
      },
      {
        numLabel: t('৩', '03'),
        icon: <Globe2 className="w-4 h-4 text-[#C8102E]" aria-hidden="true" />,
        title: t('জিও-লোকেশন ও বিভাগীয় ট্যাগিং', 'Geo-Location & Category Tagging'),
        desc: t(
          'স্বয়ংক্রিয়ভাবে সংবাদগুলোকে ৬৪ জেলা এবং ১২টি নির্দিষ্ট বিভাগে শ্রেণিবদ্ধ করা।',
          'Automatically mapping and classifying stories across all 64 districts of Bangladesh and 12 news verticals.'
        ),
      },
      {
        numLabel: t('৪', '04'),
        icon: <Cpu className="w-4 h-4 text-[#C8102E]" aria-hidden="true" />,
        title: t('লাইভ ফিড ডেলিভারি', 'Live Feed Delivery'),
        desc: t(
          'কোনো রিলোড ছাড়াই পাঠকের স্ক্রিনে সর্বশেষ ব্রেকিং নিউজ ও সময়ানুক্রমিক আপডেট পৌঁছে দেওয়া।',
          'Delivering breaking stories and chronological updates smoothly without intrusive full-page reloads.'
        ),
      },
    ];

    const innovixServices = [
      t('কাস্টম সফটওয়্যার ডেভেলপমেন্ট (Custom Software Development)', 'Custom Software Development'),
      t('ওয়েব ও ই-কমার্স ডেভেলপমেন্ট (Web & E-Commerce Development)', 'Web & E-Commerce Development'),
      t('ডিজিটাল মার্কেটিং ও ব্র্যান্ডিং (Digital Marketing & Advertising)', 'Digital Marketing & Brand Strategy'),
      t('গ্রাফিক ডিজাইন ও ইউআই/ইউএক্স (Graphic Design & UI/UX)', 'Graphic Design & UI/UX Systems'),
      t('আইটি শিক্ষা ও প্রশিক্ষণ (Education & Training)', 'IT Education & Training'),
    ];

    const techStack = ['JavaScript', 'PHP', 'Laravel', 'Python', 'Java', 'SQL', 'Linux', 'Cloud Server'];

    const faqsBn = [
      {
        q: '১. কেন আমি অন্য সব নিউজ পোর্টাল বাদ দিয়ে শুধুমাত্র Next News BD ব্যবহার করব?',
        a: 'সাধারণ নিউজ পোর্টালগুলোতে আপনি কেবল একটি নির্দিষ্ট প্রতিষ্ঠানের খবর পড়তে পারেন, যার ফলে সম্পূর্ণ চিত্র জানতে আপনাকে ১০-১৫টি আলাদা ওয়েবসাইটে ঘুরতে হয়। Next News BD দেশের ২৩টিরও বেশি শীর্ষস্থানীয় ও বিশ্বস্ত সংবাদমাধ্যমের খবর এক প্ল্যাটফর্মে নিয়ে এসেছে। ফলে একটিমাত্র ওয়েবসাইটে এসেই আপনি সব শীর্ষ মিডিয়ার সর্বশেষ খবর, তুলনামূলক বিশ্লেষণ এবং ৬৪ জেলার আপডেট মুহূর্তেই পেয়ে যাবেন—যা আপনার মূল্যবান সময় ও মোবাইল ডেটা সাশ্রয় করে।',
      },
      {
        q: '২. এখানকার সংবাদগুলো কতটা নির্ভরযোগ্য ও গুজবমুক্ত?',
        a: 'আমরা কোনো মনগড়া বা যাচাইহীন খবর প্রকাশ করি না। আমাদের প্ল্যাটফর্মে যুক্ত প্রতিটি সংবাদ দেশের প্রতিষ্ঠিত ও সচল সংবাদমাধ্যম (যাচাইকৃত সূত্র) থেকে সরাসরি সংগ্রহ করা হয়। প্রতিটি খবরের সাথে মূল সংবাদমাধ্যমের নাম এবং প্রকাশের সঠিক সময় উল্লেখ থাকে। এছাড়াও পাঠকদের স্বচ্ছতা নিশ্চিত করতে আমাদের নিজস্ব ‘সংবাদ সূত্র ডিরেক্টরি’ এবং ‘সংশোধন ও অভিযোগ’ ব্যবস্থা রয়েছে।',
      },
      {
        q: '৩. আমি কি আমার নিজ জেলার স্থানীয় খবর এখানে পাব?',
        a: 'হ্যাঁ, অবশ্যই। আমাদের উন্নত জিও-ম্যাপিং ও স্মার্ট ট্যাগিং প্রযুক্তির মাধ্যমে দেশের ৬৪ জেলার খবর আলাদাভাবে সাজানো থাকে। আপনি যেকোনো সময় আপনার নিজ জেলা নির্বাচন করে সেখানকার সর্বশেষ খবর পড়তে পারবেন।',
      },
      {
        q: '৪. ওয়েবসাইটটি কি মোবাইল ফোনে ব্যবহার করা সহজ এবং দ্রুতগতির?',
        a: 'জি, মডার্ন ইনোভিক্স (Modern Innovix)-এর আধুনিক সফটওয়্যার আর্কিটেকচারে তৈরি হওয়ায় ওয়েবসাইটটি অত্যন্ত হালকা (Lightweight) এবং আল্ট্রা-ফাস্ট। বিরক্তিকর পপ-আপ বিজ্ঞাপন ছাড়াই এটি যেকোনো স্মার্টফোন, ট্যাবলেট বা কম্পিউটারে চোখের পলকে লোড হয়।',
      },
      {
        q: '৫. আমি কি ইংরেজি ভাষায় খবর পড়তে পারব?',
        a: 'হ্যাঁ। ওয়েবসাইটের উপরের ডানদিকে থাকা ভাষা পরিবর্তন বাটনে (বাংলা / English) এক ক্লিক করেই আপনি বাংলা ও ইংরেজি—উভয় ভাষায় সংবাদ পড়ার সুবিধা পাবেন।',
      },
      {
        q: '৬. Next News BD ব্যবহার করতে কি কোনো সাবস্ক্রিপশন ফি লাগে?',
        a: 'না, Next News BD সম্পূর্ণ ফ্রি। কোনো লগইন বা পেমেন্ট ছাড়াই আপনি ২৪ ঘণ্টা দেশের ও বিশ্বের সর্বশেষ সংবাদ পড়তে পারবেন।',
      },
    ];

    const faqsEn = [
      {
        q: '1. Why should I use only Next News BD instead of visiting multiple news websites?',
        a: 'Traditional news portals only show reports from a single outlet, forcing you to browse 10–15 different websites to get the full picture. Next News BD aggregates real-time news from over 23+ trusted and leading media outlets onto one single platform. You get all breaking headlines, multi-source perspectives, and hyper-local updates from all 64 districts in one place—saving you both time and mobile data.',
      },
      {
        q: '2. How reliable and fake-news-free is the content on Next News BD?',
        a: 'We do not publish unverified rumors. Every news item on our platform is fetched directly from active, verified, and established media sources. Each headline transparently displays its original publisher and exact timestamp, backed by our dedicated News Source Directory and Correction & Complaint system.',
      },
      {
        q: '3. Can I find local news from my specific district?',
        a: 'Yes. Powered by our smart geo-tagging engine, news is categorized across all 64 districts of Bangladesh. You can easily filter and read the latest updates from your hometown with a single click.',
      },
      {
        q: '4. Is the website fast and clutter-free on mobile devices?',
        a: 'Absolutely. Engineered by Modern Innovix, Next News BD features a lightweight, ad-clutter-free UI that loads instantaneously on any smartphone or desktop—even on slower internet connections.',
      },
      {
        q: '5. Can I read news in English as well?',
        a: 'Yes! With our one-click bilingual toggle (বাংলা / English) in the top navigation bar, both local and international readers can seamlessly switch languages anytime.',
      },
      {
        q: '6. Is Next News BD free to use?',
        a: 'Yes, Next News BD is 100% free for everyone, 24/7, with no mandatory registration or subscription fees.',
      },
    ];

    const activeFaqs = faqLang === 'en' ? faqsEn : faqsBn;

    const aboutSectionsList = (data.aboutSections || [])
      .filter((sec) => sec.is_visible)
      .sort((a, b) => a.display_order - b.display_order);
    const sectionByKey = new Map(aboutSectionsList.map((s) => [s.section_key, s]));
    const heroSection = sectionByKey.get('hero');
    const missionSection = sectionByKey.get('mission');
    const commitmentSection = sectionByKey.get('commitment');
    const poweredBySection = sectionByKey.get('powered_by');
    const customSections = aboutSectionsList.filter(
      (s) => !['hero', 'mission', 'commitment', 'powered_by'].includes(s.section_key)
    );

    const founder = data.founderProfile;
    const founderEnabled = founder ? founder.is_enabled : true;
    const frameClass =
      founder?.frame_style === 'circle'
        ? 'rounded-full'
        : founder?.frame_style === 'square'
          ? 'rounded-none'
          : 'rounded-2xl';
    const founderNameDisplay = founder
      ? lang === 'en'
        ? founder.full_name || 'Joy Dutta'
        : `${founder.full_name_bn || 'জয় দত্ত'} (${founder.full_name || 'Joy Dutta'})`
      : t('জয় দত্ত (Joy Dutta)', 'Joy Dutta');
    const founderDesignationDisplay = founder
      ? lang === 'en'
        ? founder.designation
        : founder.designation_bn
      : t('প্রতিষ্ঠাতা ও প্রধান নির্মাতা, Next News BD', 'Founder & Lead Creator, Next News BD');
    const founderBioDisplay = founder
      ? lang === 'en'
        ? founder.detailed_bio || founder.short_bio
        : founder.detailed_bio_bn || founder.short_bio_bn
      : t(
          'প্রযুক্তি ও ডিজিটাল গণমাধ্যমের সমন্বয়ে বাংলাদেশের পাঠকদের জন্য একটি স্মার্ট, স্বচ্ছ ও আধুনিক সংবাদ প্ল্যাটফর্ম গড়ে তোলার স্বপ্ন থেকে Next News BD উদ্ভাবন করেছেন জয় দত্ত।',
          'Driven by the vision of building a smart, transparent, and modern digital journalism gateway for Bangladesh, Joy Dutta founded Next News BD.'
        );
    const founderBackgroundDisplay = founder
      ? lang === 'en'
        ? founder.background
        : founder.background_bn
      : t('উদ্যোক্তা ও প্রতিষ্ঠাতা · মডার্ন ইনোভিক্স (এপ্রিল ২০২৩)', 'Founder & Entrepreneur · Modern Innovix (Est. April 2023)');
    const founderVisionDisplay = founder
      ? lang === 'en'
        ? founder.vision
        : founder.vision_bn
      : '';

    return (
      <main className="max-w-5xl mx-auto px-4 py-8 sm:py-10 space-y-10">
        {/* Editorial Hero Banner (Dynamic from Super Admin About Us studio) */}
        {heroSection !== undefined ? (
          <section className="rounded-xl bg-gradient-to-br from-[#0B192C] via-[#12243d] to-[#1a1834] text-white p-6 sm:p-9 border border-slate-800 shadow-sm space-y-4">
            <div className="inline-flex items-center gap-2 text-xs font-semibold text-rose-300 tracking-wide">
              <Newspaper className="w-4 h-4 text-[var(--brand-accent)]" aria-hidden="true" />
              <span>{t('আমাদের সম্পর্কে (About Next News BD)', 'About Next News BD')}</span>
            </div>
            <h1 className="text-2xl sm:text-3xl md:text-4xl font-extrabold leading-tight">
              {lang === 'en' ? heroSection.title_en : heroSection.title_bn}
            </h1>
            <div className="space-y-3 text-sm sm:text-base text-slate-200 leading-relaxed max-w-4xl">
              <p>{lang === 'en' ? heroSection.body_en : heroSection.body_bn}</p>
              {missionSection && (
                <p className="text-slate-300">
                  <strong className="text-white">
                    {lang === 'en' ? missionSection.title_en : missionSection.title_bn}:{' '}
                  </strong>
                  {lang === 'en' ? missionSection.body_en : missionSection.body_bn}
                </p>
              )}
            </div>
          </section>
        ) : (
          <section className="rounded-xl bg-gradient-to-br from-[#0B192C] via-[#12243d] to-[#1a1834] text-white p-6 sm:p-9 border border-slate-800 shadow-sm space-y-4">
            <div className="inline-flex items-center gap-2 text-xs font-semibold text-rose-300 tracking-wide">
              <Newspaper className="w-4 h-4 text-[var(--brand-accent)]" aria-hidden="true" />
              <span>{t('আমাদের সম্পর্কে (About Next News BD)', 'About Next News BD')}</span>
            </div>
            <h1 className="text-2xl sm:text-3xl md:text-4xl font-extrabold leading-tight">
              {t(
                'তথ্যের নতুন দিগন্ত: দ্রুত, নির্ভুল ও যাচাইকৃত সংবাদের আধুনিক প্ল্যাটফর্ম',
                'A New Horizon in Information: Fast, Accurate & Verified News Platform'
              )}
            </h1>
            {missionSection && (
              <p className="text-sm sm:text-base text-slate-200 leading-relaxed max-w-4xl">
                {lang === 'en' ? missionSection.body_en : missionSection.body_bn}
              </p>
            )}
          </section>
        )}

        {/* Custom Super Admin About Sections (if added) */}
        {customSections.length > 0 && (
          <section
            className={`grid grid-cols-1 gap-4 ${
              customSections.length % 3 === 0 ? 'md:grid-cols-3' : 'md:grid-cols-2'
            }`}
          >
            {customSections.map((sec) => (
              <div
                key={sec.id}
                className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2 shadow-xs"
              >
                <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                  {lang === 'en' ? sec.title_en : sec.title_bn}
                </h2>
                <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed whitespace-pre-line">
                  {lang === 'en' ? sec.body_en : sec.body_bn}
                </p>
              </div>
            ))}
          </section>
        )}

        {/* Section 1: Why Next News BD Stands Out (6 Cards) */}
        <section aria-label={t('কেন Next News BD আলাদা', 'Why Next News BD Stands Out')} className="space-y-5">
          <div className="border-b border-slate-200 dark:border-slate-800 pb-3">
            <h2 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">
              {t('কেন Next News BD অন্যান্য নিউজ মিডিয়া থেকে আলাদা?', 'Why Next News BD Stands Out from Other News Media')}
            </h2>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {differentiators.map((item) => (
              <div
                key={item.title}
                className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-2.5 shadow-xs"
              >
                <div className="flex items-center gap-2.5">
                  <span className="w-9 h-9 rounded-lg bg-rose-50 dark:bg-rose-950/40 flex items-center justify-center shrink-0">
                    {item.icon}
                  </span>
                  <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white leading-snug">
                    {item.title}
                  </h3>
                </div>
                <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  {item.body}
                </p>
              </div>
            ))}
          </div>
          <div className="flex flex-wrap gap-3 text-xs font-semibold">
            <button
              type="button"
              onClick={() => navigateTo('/sources')}
              className="px-3.5 py-2 rounded-lg bg-slate-100 dark:bg-slate-800 text-[var(--brand-primary)] dark:text-white hover:bg-[var(--brand-accent)] hover:text-white transition-colors"
            >
              {t('সংবাদ সূত্র ডিরেক্টরি দেখুন →', 'Explore Publisher Directory →')}
            </button>
            <button
              type="button"
              onClick={() => navigateTo('/districts')}
              className="px-3.5 py-2 rounded-lg bg-slate-100 dark:bg-slate-800 text-[var(--brand-primary)] dark:text-white hover:bg-[var(--brand-accent)] hover:text-white transition-colors"
            >
              {t('৬৪ জেলার সংবাদ দেখুন →', 'Browse 64 Districts News →')}
            </button>
            <button
              type="button"
              onClick={() => navigateTo('/corrections')}
              className="px-3.5 py-2 rounded-lg bg-slate-100 dark:bg-slate-800 text-[var(--brand-primary)] dark:text-white hover:bg-[var(--brand-accent)] hover:text-white transition-colors"
            >
              {t('সংশোধন ও অভিযোগ কেন্দ্র →', 'Corrections & Claims Desk →')}
            </button>
          </div>
        </section>

        {/* Section 2: Technology Architecture (4 Steps) */}
        <section
          aria-label={t('আমাদের প্রযুক্তি ও কার্যপ্রণালী', 'Technology Architecture')}
          className="p-6 sm:p-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-900/70 space-y-5"
        >
          <div>
            <h2 className="text-xl font-bold text-slate-900 dark:text-white">
              {t('আমাদের প্রযুক্তি ও কার্যপ্রণালী (Technology Architecture)', 'Our Technology & Architecture')}
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 mt-1">
              {t(
                'Next News BD কোনো সাধারণ নিউজ পোর্টাল নয়; এটি একটি আধুনিক ডেটা-ইঞ্জিনিয়ারিং প্ল্যাটফর্ম। আমাদের সিস্টেমটি মূলত চারটি ধাপে কাজ করে:',
                'Next News BD is not a conventional portal—it is a modern data-engineering news platform powered by a four-stage real-time pipeline:'
              )}
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {architectureSteps.map((step) => (
              <div
                key={step.numLabel}
                className="p-4 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2"
              >
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center justify-center w-7 h-7 rounded-md bg-[var(--brand-primary)] text-white text-xs font-bold font-mono-tabular">
                    {step.numLabel}
                  </span>
                  {step.icon}
                </div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">{step.title}</h3>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">{step.desc}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Section 3: Dynamic Founder Profile & Powered By (Modern Innovix) */}
        {(founderEnabled || poweredBySection) && (
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {founderEnabled && (
              <div
                className={`${
                  poweredBySection ? 'lg:col-span-5' : 'lg:col-span-12'
                } p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4 flex flex-col justify-between shadow-xs`}
              >
                <div className="space-y-4">
                  <div className="inline-flex items-center gap-2 text-xs font-bold text-[var(--brand-accent)]">
                    <UserCheck className="w-4 h-4" aria-hidden="true" />
                    <span>{t('প্রতিষ্ঠাতা ও কারিগরি নির্মাতা', 'Founder & Lead Architect')}</span>
                  </div>

                  <div className="flex items-center gap-4">
                    <div
                      className={`w-24 h-24 shrink-0 overflow-hidden border-2 border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 flex items-center justify-center ${frameClass}`}
                    >
                      {founder?.image_url ? (
                        <img
                          src={founder.image_url}
                          alt={founder.image_alt || founderNameDisplay}
                          className={`w-full h-full object-cover ${getPortraitCropClass(founder.crop_position)}`}
                        />
                      ) : (
                        <span className="font-display text-2xl font-extrabold text-[var(--brand-primary)] dark:text-white">
                          {(founder?.full_name || 'JD')
                            .split(' ')
                            .slice(0, 2)
                            .map((w) => w[0])
                            .join('')
                            .toUpperCase()}
                        </span>
                      )}
                    </div>
                    <div className="min-w-0">
                      <h2 className="text-xl font-extrabold text-slate-900 dark:text-white leading-snug">
                        {founderNameDisplay}
                      </h2>
                      <p className="text-xs font-semibold text-slate-500 dark:text-slate-400 italic mt-0.5">
                        {founderDesignationDisplay}
                      </p>
                    </div>
                  </div>

                  <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                    {founderBioDisplay}
                  </p>

                  {founderVisionDisplay && (
                    <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-300 italic">
                      “{founderVisionDisplay}”
                    </div>
                  )}

                  {founder?.social_links && (
                    <div className="flex flex-wrap items-center gap-3 text-xs font-semibold">
                      {founder.social_links.linkedin && /^https?:\/\//i.test(founder.social_links.linkedin) && (
                        <a
                          href={founder.social_links.linkedin}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[var(--brand-primary)] dark:text-slate-200 hover:text-[var(--brand-accent)] underline"
                        >
                          LinkedIn
                        </a>
                      )}
                      {founder.social_links.facebook && /^https?:\/\//i.test(founder.social_links.facebook) && (
                        <a
                          href={founder.social_links.facebook}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[var(--brand-primary)] dark:text-slate-200 hover:text-[var(--brand-accent)] underline"
                        >
                          Facebook
                        </a>
                      )}
                      {founder.social_links.x && /^https?:\/\//i.test(founder.social_links.x) && (
                        <a
                          href={founder.social_links.x}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[var(--brand-primary)] dark:text-slate-200 hover:text-[var(--brand-accent)] underline"
                        >
                          X
                        </a>
                      )}
                      {founder.social_links.website && /^https?:\/\//i.test(founder.social_links.website) && (
                        <a
                          href={founder.social_links.website}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[var(--brand-primary)] dark:text-slate-200 hover:text-[var(--brand-accent)] underline"
                        >
                          {t('ওয়েবসাইট', 'Website')}
                        </a>
                      )}
                    </div>
                  )}
                </div>

                {founderBackgroundDisplay && (
                  <div className="pt-3 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                    {founderBackgroundDisplay}
                  </div>
                )}
              </div>
            )}

            {poweredBySection !== undefined && (
              <div
                className={`${
                  founderEnabled ? 'lg:col-span-7' : 'lg:col-span-12'
                } p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4 shadow-xs`}
              >
                <div className="inline-flex items-center gap-2 text-xs font-bold text-[var(--brand-accent)]">
                  <Building2 className="w-4 h-4" aria-hidden="true" />
                  <span>{lang === 'en' ? poweredBySection.title_en : poweredBySection.title_bn}</span>
                </div>
                <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                  {lang === 'en' ? poweredBySection.body_en : poweredBySection.body_bn}
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs bg-slate-50 dark:bg-slate-950/60 p-4 rounded-lg border border-slate-200 dark:border-slate-800">
                  <div>
                    <span className="font-bold text-slate-900 dark:text-white block">{t('প্রতিষ্ঠা ও নেতৃত্ব:', 'Founded & Led By:')}</span>
                    <span className="text-slate-600 dark:text-slate-400">
                      {t('এপ্রিল ২০২৩ · উদ্যোক্তা জয় দত্ত', 'April 2023 · Founded by Joy Dutta')}
                    </span>
                  </div>
                  <div>
                    <span className="font-bold text-slate-900 dark:text-white block">{t('প্রধান কার্যালয়:', 'Headquarters:')}</span>
                    <span className="text-slate-600 dark:text-slate-400">
                      {t('রেল রোড, যশোর, বাংলাদেশ (Rail Road, Jashore)', 'Rail Road, Jashore, Bangladesh')}
                    </span>
                  </div>
                  <div className="sm:col-span-2">
                    <span className="font-bold text-slate-900 dark:text-white block">{t('মূল লক্ষ্য ও মূল্যবোধ:', 'Core Motto & Values:')}</span>
                    <span className="text-slate-700 dark:text-slate-300 italic">
                      {t('"আমরা যা প্রতিশ্রুতি দিই, তা-ই বাস্তবায়ন করি"', '"We deliver everything we promise"')}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                  <div>
                    <h3 className="font-bold text-slate-900 dark:text-white mb-2">
                      {t('বিশেষত্ব ও সেবাসমূহ', 'Core Services & Expertise')}
                    </h3>
                    <ul className="space-y-1.5 text-slate-600 dark:text-slate-400">
                      {innovixServices.map((srv) => (
                        <li key={srv} className="flex items-start gap-1.5">
                          <CheckCircle2 className="w-3.5 h-3.5 text-[var(--brand-accent)] shrink-0 mt-0.5" aria-hidden="true" />
                          <span>{srv}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                  <div>
                    <h3 className="font-bold text-slate-900 dark:text-white mb-2">
                      {t('প্রযুক্তিগত সক্ষমতা', 'Engineering Stack')}
                    </h3>
                    <p className="text-slate-600 dark:text-slate-400 leading-relaxed mb-2.5">
                      {t(
                        'আধুনিক প্রোগ্রামিং ও সার্ভার প্রযুক্তি ব্যবহার করে উচ্চগতির, নিরাপদ ও স্কেলেবল ডিজিটাল সল্যুশন তৈরি:',
                        'Building fast, secure, and scalable digital platforms using modern software and cloud stacks:'
                      )}
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {techStack.map((tech) => (
                        <span
                          key={tech}
                          className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-mono text-[11px] text-slate-800 dark:text-slate-200"
                        >
                          {tech}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </section>
        )}

        {/* Section 4: Commitment Pledge */}
        {commitmentSection !== undefined && (
          <section className="p-6 rounded-xl bg-rose-50/80 dark:bg-rose-950/30 border border-rose-200/80 dark:border-rose-900/60 space-y-2">
            <div className="flex items-center gap-2 text-xs font-bold text-[var(--brand-accent)]">
              <Quote className="w-4 h-4" aria-hidden="true" />
              <span>{lang === 'en' ? commitmentSection.title_en : commitmentSection.title_bn}</span>
            </div>
            <blockquote className="text-sm sm:text-base font-semibold text-slate-900 dark:text-white italic leading-relaxed">
              {lang === 'en' ? commitmentSection.body_en : commitmentSection.body_bn}
            </blockquote>
          </section>
        )}

        {/* Section 5: Bilingual Interactive FAQ (বাংলা & English) */}
        <section aria-label={t('সাধারণ জিজ্ঞাসাসমূহ (FAQ)', 'Frequently Asked Questions (FAQ)')} className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
            <div className="flex items-center gap-2">
              <HelpCircle className="w-5 h-5 text-[var(--brand-accent)]" aria-hidden="true" />
              <h2 className="text-xl font-bold text-slate-900 dark:text-white">
                {faqLang === 'en'
                  ? 'Frequently Asked Questions (FAQ)'
                  : 'সাধারণ জিজ্ঞাসাসমূহ (FAQ)'}
              </h2>
            </div>

            <div className="inline-flex items-center rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 p-0.5 text-xs">
              <button
                type="button"
                onClick={() => {
                  setFaqLang('bn');
                  setOpenFaqIdx(0);
                }}
                className={`px-3 py-1 rounded-md font-semibold transition-colors cursor-pointer ${
                  faqLang === 'bn' ? 'bg-[var(--brand-primary)] text-white' : 'text-slate-700 dark:text-slate-300'
                }`}
              >
                বাংলা সংস্করণ
              </button>
              <button
                type="button"
                onClick={() => {
                  setFaqLang('en');
                  setOpenFaqIdx(0);
                }}
                className={`px-3 py-1 rounded-md font-semibold transition-colors cursor-pointer ${
                  faqLang === 'en' ? 'bg-[var(--brand-primary)] text-white' : 'text-slate-700 dark:text-slate-300'
                }`}
              >
                English Version
              </button>
            </div>
          </div>

          <div className="space-y-3">
            {activeFaqs.map((item, idx) => {
              const isOpen = openFaqIdx === idx;
              return (
                <div
                  key={item.q}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden"
                >
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenFaqIdx(isOpen ? null : idx)}
                    className="w-full px-5 py-4 text-left flex items-center justify-between gap-4 hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors cursor-pointer"
                  >
                    <span className="text-sm font-bold text-slate-900 dark:text-white leading-snug">
                      {item.q}
                    </span>
                    <ChevronDown
                      className={`w-4 h-4 text-slate-500 shrink-0 transition-transform duration-200 ${
                        isOpen ? 'rotate-180 text-[var(--brand-accent)]' : ''
                      }`}
                      aria-hidden="true"
                    />
                  </button>
                  {isOpen && (
                    <div className="px-5 pb-4 pt-1 text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed border-t border-slate-100 dark:border-slate-800/80">
                      {item.a}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        {/* Copyright & Attribution Bar */}
        <div className="pt-4 border-t border-slate-200 dark:border-slate-800 text-center text-xs text-slate-500 dark:text-slate-400">
          {t(
            data.settings?.footer_copyright_bn ||
              '© ২০২৬ Next News BD | প্রতিষ্ঠাতা: জয় দত্ত | কারিগরি সহযোগিতায় (Powered By): মডার্ন ইনোভিক্স (Modern Innovix), যশোর, বাংলাদেশ।',
            data.settings?.footer_copyright_en ||
              '© 2026 Next News BD | Founder: Joy Dutta | Powered By: Modern Innovix, Jashore, Bangladesh.'
          )}
        </div>
      </main>
    );
  }

  if (page === 'contact') {
    const contactEmail = data.settings?.contact_email || 'editorial@nextnewsbd.com';
    const contactPhone = data.settings?.contact_phone || '+880 1700-000000';
    const officeAddress = t(
      data.settings?.office_address_bn || 'রেল রোড, যশোর ও কারওয়ান বাজার মিডিয়া জোন, ঢাকা, বাংলাদেশ।',
      data.settings?.office_address_en || 'Rail Road, Jashore & Karwan Bazar Media Zone, Dhaka, Bangladesh.'
    );

    const handleContactSubmit = async (e: React.FormEvent) => {
      e.preventDefault();
      setContactSending(true);
      setContactError(null);
      setContactSuccessId(null);
      try {
        const res = await fetch('/api/contact', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(contactForm),
        });
        const json = await res.json();
        if (!res.ok) {
          throw new Error(json.error || t('বার্তা পাঠানো যায়নি।', 'Failed to send message.'));
        }
        setContactSuccessId(json.id);
        setContactForm({ name: '', email: '', subject: '', message: '' });
      } catch (err) {
        setContactError(err instanceof Error ? err.message : t('একটি ত্রুটি হয়েছে।', 'Something went wrong.'));
      } finally {
        setContactSending(false);
      }
    };

    return (
      <main className="max-w-5xl mx-auto px-4 py-10 space-y-8">
        <div className="border-b border-slate-200 dark:border-slate-800 pb-4">
          <h1 className="text-2xl md:text-3xl font-bold text-slate-900 dark:text-white">
            {t('আমাদের সাথে যোগাযোগ করুন', 'Contact NEXT NEWS BD')}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
            {t(
              'সম্পাদকীয় মতামত, সংবাদ সূত্র যুক্তকরণ, বিজ্ঞাপন অথবা কারিগরি সহায়তার জন্য নিচের ফর্মে বার্তা পাঠান।',
              'Reach out for editorial inquiries, publisher partnerships, technical feedback, or commercial questions.'
            )}
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-5 space-y-4">
            <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4">
              <div className="flex items-start gap-3">
                <Mail className="w-5 h-5 text-[var(--brand-accent)] shrink-0 mt-0.5" aria-hidden="true" />
                <div>
                  <h2 className="text-xs font-bold uppercase text-slate-500">{t('ইমেইল ডেস্ক', 'Email Desk')}</h2>
                  <a href={`mailto:${contactEmail}`} className="text-sm font-semibold text-slate-900 dark:text-white hover:underline">
                    {contactEmail}
                  </a>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <Phone className="w-5 h-5 text-[var(--brand-accent)] shrink-0 mt-0.5" aria-hidden="true" />
                <div>
                  <h2 className="text-xs font-bold uppercase text-slate-500">{t('ফোন ও হেল্পলাইন', 'Phone & Helpline')}</h2>
                  <p className="text-sm font-semibold text-slate-900 dark:text-white tabular-nums">{contactPhone}</p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <MapPin className="w-5 h-5 text-[var(--brand-accent)] shrink-0 mt-0.5" aria-hidden="true" />
                <div>
                  <h2 className="text-xs font-bold uppercase text-slate-500">{t('কার্যালয়', 'Office Address')}</h2>
                  <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">{officeAddress}</p>
                </div>
              </div>
            </div>

            <div className="p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 space-y-2 text-xs text-slate-600 dark:text-slate-400">
              <p className="font-bold text-slate-800 dark:text-slate-200">
                {t('দ্রুত লিংকসমূহ', 'Quick Routing')}
              </p>
              <div className="flex flex-wrap gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => navigateTo('/advertise')}
                  className="px-3 py-1.5 rounded bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-semibold hover:border-[var(--brand-accent)]"
                >
                  {t('বিজ্ঞাপন ফর্ম →', 'Ad Booking →')}
                </button>
                <button
                  type="button"
                  onClick={() => navigateTo('/corrections')}
                  className="px-3 py-1.5 rounded bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-semibold hover:border-[var(--brand-accent)]"
                >
                  {t('সংশোধন ও অভিযোগ →', 'Corrections Desk →')}
                </button>
              </div>
            </div>
          </div>

          <form
            onSubmit={handleContactSubmit}
            className="lg:col-span-7 p-6 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 space-y-4 shadow-xs"
          >
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">
              {t('সরাসরি বার্তা পাঠান', 'Send a Direct Message')}
            </h2>

            {contactSuccessId && (
              <div role="status" className="p-4 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-900 dark:text-emerald-200 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>
                  {t(
                    `আপনার বার্তা সফলভাবে পাঠানো হয়েছে (রেফারেন্স আইডি: ${contactSuccessId})। আমাদের টিম শীঘ্রই উত্তর দেবে।`,
                    `Your message has been delivered to our inbox (Reference ID: ${contactSuccessId}). Our desk will respond shortly.`
                  )}
                </span>
              </div>
            )}

            {contactError && (
              <div role="alert" className="p-3 rounded-lg bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300">
                {contactError}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="contact-name" className="block text-xs font-semibold mb-1">
                  {t('আপনার নাম *', 'Your Name *')}
                </label>
                <input
                  id="contact-name"
                  required
                  value={contactForm.name}
                  onChange={(e) => setContactForm({ ...contactForm, name: e.target.value })}
                  className="w-full px-3.5 py-2.5 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg"
                />
              </div>
              <div>
                <label htmlFor="contact-email" className="block text-xs font-semibold mb-1">
                  {t('ইমেইল ঠিকানা *', 'Email Address *')}
                </label>
                <input
                  id="contact-email"
                  type="email"
                  required
                  value={contactForm.email}
                  onChange={(e) => setContactForm({ ...contactForm, email: e.target.value })}
                  className="w-full px-3.5 py-2.5 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg"
                />
              </div>
            </div>

            <div>
              <label htmlFor="contact-subject" className="block text-xs font-semibold mb-1">
                {t('বিষয়', 'Subject')}
              </label>
              <input
                id="contact-subject"
                value={contactForm.subject}
                onChange={(e) => setContactForm({ ...contactForm, subject: e.target.value })}
                placeholder={t('যেমন: প্রকাশক ফিড যুক্তকরণ / সাধারণ প্রশ্ন', 'e.g. Publisher Feed Partnership / Inquiry')}
                className="w-full px-3.5 py-2.5 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg"
              />
            </div>

            <div>
              <label htmlFor="contact-message" className="block text-xs font-semibold mb-1">
                {t('বিস্তারিত বার্তা *', 'Message *')}
              </label>
              <textarea
                id="contact-message"
                required
                rows={4}
                value={contactForm.message}
                onChange={(e) => setContactForm({ ...contactForm, message: e.target.value })}
                className="w-full px-3.5 py-2.5 text-sm bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg"
              />
            </div>

            <button
              type="submit"
              disabled={contactSending}
              className="inline-flex items-center gap-2 px-6 py-2.5 text-sm font-bold text-white bg-[var(--brand-primary)] hover:bg-[var(--brand-accent)] rounded-lg transition-colors disabled:opacity-60 cursor-pointer"
            >
              <Send className="w-4 h-4" aria-hidden="true" />
              <span>{contactSending ? t('পাঠানো হচ্ছে...', 'Sending...') : t('বার্তা পাঠান', 'Send Message')}</span>
            </button>
          </form>
        </div>
      </main>
    );
  }

  const contentMapBn: Record<string, { title: string; paragraphs: string[] }> = {
    about: {
      title: 'NEXT NEWS BD সম্পর্কে',
      paragraphs: [
        'NEXT NEWS BD বাংলাদেশের একটি আধুনিক এআই-চালিত জাতীয় সংবাদ এগ্রিগেশন ও মিডিয়া ইন্টেলিজেন্স প্ল্যাটফর্ম। আমাদের লক্ষ্য হলো দেশের ও আন্তর্জাতিক নির্ভরযোগ্য সংবাদমাধ্যমগুলোর প্রতিবেদন এক জায়গায় সুশৃঙ্খলভাবে তুলে ধরা, যাতে পাঠকেরা দ্রুত মূল তথ্য জানতে পারেন এবং মূল প্রকাশকের ওয়েবসাইটে গিয়ে সম্পূর্ণ প্রতিবেদন পড়তে পারেন।',
        'প্ল্যাটফর্মটি ৬৪ জেলার আঞ্চলিক সংবাদ, বহু-উৎস তুলনামূলক বিশ্লেষণ এবং নিরপেক্ষ এআই সারসংক্ষেপকে একত্রিত করে, তবে কখনোই মূল প্রকাশকের স্বীকৃতি বা কপিরাইট ক্ষুণ্ন করে না।',
      ],
    },
    'editorial-policy': {
      title: 'সম্পাদকীয় ও এআই ব্যবহারের নীতিমালা',
      paragraphs: [
        '১. তথ্য যাচাই ও স্বচ্ছতা: এআই সিস্টেম কখনো কোনো তথ্য, তারিখ, উদ্ধৃতি বা পরিসংখ্যান বানিয়ে তৈরি করে না। প্রতিটি সারসংক্ষেপের সাথে "এআই-উৎপাদিত সারসংক্ষেপ" লেবেল ও মূল প্রকাশকের সরাসরি লিংক প্রদর্শিত হয়।',
        '২. সংবেদনশীল সংবাদ নিয়ন্ত্রণ: নির্বাচন, সাম্প্রদায়িক ঘটনা, অপরাধের অভিযোগ, মৃত্যু বা জনস্বাস্থ্য জরুরি অবস্থার মতো সংবেদনশীল সংবাদ মানবিক সম্পাদকীয় অনুমোদন ছাড়া স্বয়ংক্রিয়ভাবে প্রকাশিত হয় না।',
        '৩. ভিন্নমত প্রদর্শন: একাধিক সংবাদমাধ্যমে ভিন্ন বা পরস্পরবিরোধী তথ্য প্রকাশিত হলে NEXT NEWS BD সেগুলোকে মিশিয়ে না ফেলে উৎস উল্লেখসহ আলাদাভাবে প্রদর্শন করে।',
      ],
    },
    privacy: {
      title: 'গোপনীয়তা ও ব্যক্তিগত উপাত্ত সুরক্ষা নীতি (PDPA 2026)',
      paragraphs: [
        'বাংলাদেশের Personal Data Protection Act, 2026-এর সাথে সামঞ্জস্য রেখে NEXT NEWS BD পাঠকদের জন্য নিবন্ধনবিহীন (Account-free) সংবাদ পাঠের সুবিধা নিশ্চিত করে।',
        'আমরা কোনো অপরিহার্য নয় এমন ব্রাউজার ফিঙ্গারপ্রিন্টিং ব্যবহার করি না এবং পাঠকদের পূর্ণ আইপি ঠিকানা স্থায়ীভাবে সংরক্ষণ করি না। কেবল দৈনিক পরিবর্তনশীল সল্টের মাধ্যমে নামবিহীন সেশন পরিসংখ্যান ও আনুমানিক বিভাগীয় পাঠক প্রবণতা বিশ্লেষণ করা হয়।',
        'সাইটের ব্যবহার বুঝতে আমরা Google Analytics 4 এবং সাইট চালানোর খরচ মেটাতে Google AdSense বিজ্ঞাপন ব্যবহার করি। Google ও তার অংশীদাররা কুকি ব্যবহার করে আপনার আগের ভিজিটের ভিত্তিতে বিজ্ঞাপন দেখাতে পারে; বিস্তারিত: https://policies.google.com/technologies/ads। ইউরোপীয় ইউনিয়ন, যুক্তরাজ্য ও সুইজারল্যান্ডের পাঠকদের ক্ষেত্রে অ্যানালিটিক্স ও ব্যক্তিগতকৃত বিজ্ঞাপন কেবল সম্মতি দিলে চালু হয়; অন্য দেশে এগুলো ডিফল্টভাবে চালু থাকে। নিচের "সম্মতি প্রত্যাহার করুন" বোতাম বা কুকি ব্যানারের "প্রত্যাখ্যান" চাপলে যেকোনো সময় এগুলো বন্ধ হয়ে যায়। ব্যক্তিগতকৃত বিজ্ঞাপন বন্ধ করতে https://adssettings.google.com দেখুন।',
      ],
    },
    terms: {
      title: 'ব্যবহারের শর্তাবলি',
      paragraphs: [
        'NEXT NEWS BD-এ প্রদর্শিত সকল সংবাদ শিরোনাম, উদ্ধৃতাংশ ও মূল সংবাদের স্বত্ব সংশ্লিষ্ট মূল সংবাদ প্রকাশকের অধীনে সংরক্ষিত।',
        'প্ল্যাটফর্মের এআই সারসংক্ষেপ কেবল দ্রুত সংবাদ উপলব্ধির সহায়ক হিসেবে ব্যবহৃত হয় এবং এটি মূল সাংবাদিকতার বিকল্প নয়।',
      ],
    },
    advertise: {
      title: 'NEXT NEWS BD-এ বিজ্ঞাপন ও স্পন্সরশিপ',
      paragraphs: [
        'আপনার ব্র্যান্ড, কর্পোরেট সেবা বা স্থানীয় ব্যবসার বিজ্ঞাপন বাংলাদেশের ৬৪ জেলার সচেতন পাঠকদের কাছে পৌঁছে দিতে NEXT NEWS BD-এর স্বচ্ছ ও পাঠকবান্ধব বিজ্ঞাপন স্লট ব্যবহার করুন।',
        'সকল বিজ্ঞাপন স্পষ্টভাবে "বিজ্ঞাপন" অথবা "স্পন্সরড কনটেন্ট" হিসেবে চিহ্নিত থাকে এবং রিয়েল-টাইম ইমপ্রেশন ও ক্লিক প্রতিবেদন প্রদান করা হয়। যোগাযোগ: ads@nextnewsbd.example',
      ],
    },
    contact: {
      title: 'যোগাযোগ করুন',
      paragraphs: [
        'সম্পাদকীয় ডেস্ক ও সংবাদ সূত্র পার্টনারশিপ: editorial@nextnewsbd.example',
        'বিজ্ঞাপন ও বাণিজ্যিক যোগাযোগ: ads@nextnewsbd.example',
        'ঠিকানা: কারওয়ান বাজার মিডিয়া জোন, ঢাকা-১২১৫, বাংলাদেশ।',
      ],
    },
  };

  const contentMapEn: Record<string, { title: string; paragraphs: string[] }> = {
    about: {
      title: 'About NEXT NEWS BD',
      paragraphs: [
        'NEXT NEWS BD is a national news aggregation and media intelligence platform for Bangladesh. Our mission is to bring together trusted reporting from national, online, regional, and international publishers in one structured place while routing readers directly to the original publishers.',
        'The platform integrates 64-district regional coverage, multi-source reporting comparison, and clearly labelled AI summaries without compromising publisher attribution or copyright.',
      ],
    },
    'editorial-policy': {
      title: 'Editorial & AI Transparency Policy',
      paragraphs: [
        '1. Verification & Attribution: Our AI system never fabricates facts, dates, quotes, or statistics. Every summary carries an explicit AI Summary label and direct link to the original publisher.',
        '2. Sensitive News Moderation: Stories involving elections, communal incidents, criminal allegations, fatalities, or public health emergencies require human editorial review before publication.',
        '3. Conflicting Reports: When publishers report differing details, NEXT NEWS BD presents each source perspective side by side rather than merging conflicting claims.',
      ],
    },
    privacy: {
      title: 'Privacy & Data Protection Policy (PDPA 2026)',
      paragraphs: [
        'Aligned with the Bangladesh Personal Data Protection Act 2026, NEXT NEWS BD guarantees account-free news reading without forced registration.',
        'We do not store full raw IP addresses persistently. Anonymous daily-salted session hashes are used purely to understand aggregate reading trends and improve platform reliability.',
        'We use Google Analytics 4 to understand how the site is used and Google AdSense advertising to fund the service. Google and its partners use cookies to serve ads based on your prior visits; see https://policies.google.com/technologies/ads. For readers in the EU, UK and Switzerland, analytics and personalised ads only run after consent; elsewhere they are on by default. You can turn them off at any time with "Withdraw Consent" below or "Decline" on the cookie banner, and opt out of personalised ads at https://adssettings.google.com.',
      ],
    },
    terms: {
      title: 'Terms of Use',
      paragraphs: [
        'All headlines, excerpts, photos, and full-story copyrights belong strictly to the respective original news publishers.',
        'AI summaries on NEXT NEWS BD serve only as quick discovery aids and are never a replacement for original journalism.',
      ],
    },
    advertise: {
      title: 'Advertise & Sponsorships on NEXT NEWS BD',
      paragraphs: [
        'Reach informed readers across all 64 districts of Bangladesh using transparent, reader-friendly ad placements across desktop and mobile news views.',
        'All advertisements are clearly labelled as Advertisement or Sponsored Content with real-time impression and click reporting. Contact: ads@nextnewsbd.example',
      ],
    },
    contact: {
      title: 'Contact Us',
      paragraphs: [
        'Editorial Desk & Publisher Partnerships: editorial@nextnewsbd.example',
        'Advertising & Commercial Desk: ads@nextnewsbd.example',
        'Address: Karwan Bazar Media Zone, Dhaka-1215, Bangladesh.',
      ],
    },
  };

  const doc = (lang === 'en' ? contentMapEn[page] : contentMapBn[page]) || (lang === 'en' ? contentMapEn.about : contentMapBn.about);

  return (
    <main className="max-w-3xl mx-auto px-4 py-10 space-y-6">
      <h1 className="text-2xl md:text-3xl font-bold text-slate-900 dark:text-white border-b border-slate-200 dark:border-slate-800 pb-4">
        {doc.title}
      </h1>
      <div className="space-y-4 text-base text-slate-700 dark:text-slate-300 leading-relaxed">
        {doc.paragraphs.map((p, i) => (
          <p key={i}>{p}</p>
        ))}
      </div>

      {page === 'privacy' && (
        <div className="p-5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg space-y-3">
          <h2 className="text-base font-bold text-slate-900 dark:text-white">
            {t('আপনার সম্মতি নিয়ন্ত্রণ করুন (Consent Control)', 'Manage Your Analytics Consent')}
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-400">
            {t('বর্তমান অবস্থা:', 'Current Status:')}{' '}
            <strong>{consent === 'denied' ? t('প্রত্যাখ্যাত (Opted Out)', 'Opted Out') : t('সম্মতি প্রদত্ত', 'Granted')}</strong>
          </p>
          <div className="flex gap-3">
            <button
              type="button"
              onClick={() => {
                setAnalyticsConsent('granted');
                setConsent('granted');
              }}
              className="px-4 py-2 text-xs font-semibold text-white bg-[#0B192C] rounded"
            >
              {t('বিশ্লেষণ সম্মতি দিন', 'Grant Analytics Consent')}
            </button>
            <button
              type="button"
              onClick={() => {
                setAnalyticsConsent('denied');
                setConsent('denied');
              }}
              className="px-4 py-2 text-xs font-semibold border border-slate-300 dark:border-slate-700 rounded"
            >
              {t('সম্মতি প্রত্যাহার করুন', 'Withdraw Consent')}
            </button>
          </div>
        </div>
      )}
    </main>
  );
};
