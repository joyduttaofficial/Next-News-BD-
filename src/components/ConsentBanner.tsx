import React, { useState } from 'react';
import { useLanguage } from '../contexts/LanguageContext';
import { getAnalyticsConsent, navigateTo, setAnalyticsConsent } from '../utils/clientApi';

export const ConsentBanner: React.FC = () => {
  const [status, setStatus] = useState<'granted' | 'denied' | 'unset'>(() => getAnalyticsConsent());
  const { t } = useLanguage();

  if (status !== 'unset') return null;

  return (
    <div
      role="dialog"
      aria-label={t('গোপনীয়তা ও কুকি সম্মতি', 'Privacy & Cookie Consent')}
      className="fixed bottom-0 left-0 right-0 z-50 bg-white/95 dark:bg-slate-900/95 backdrop-blur border-t border-slate-200 dark:border-slate-800 px-4 py-2.5 shadow-sm"
    >
      <div className="max-w-7xl mx-auto flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <p className="text-xs text-slate-700 dark:text-slate-300 leading-snug">
          {t(
            'NEXT NEWS BD পাঠকদের অভিজ্ঞতা উন্নত করতে গোপনীয়তা-সম্মত ও নামবিহীন পরিসংখ্যান ব্যবহার করে।',
            'NEXT NEWS BD uses privacy-preserving, anonymous analytics to improve reader experience.'
          )}{' '}
          <a
            href="/privacy"
            onClick={(e) => {
              e.preventDefault();
              navigateTo('/privacy');
            }}
            className="underline font-semibold text-[#0B192C] dark:text-white"
          >
            {t('গোপনীয়তা নীতি', 'Privacy Policy')}
          </a>
        </p>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              setAnalyticsConsent('denied');
              setStatus('denied');
            }}
            className="px-3 py-1 text-xs font-medium text-slate-700 dark:text-slate-300 border border-slate-300 dark:border-slate-700 rounded hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            {t('প্রত্যাখ্যান', 'Decline')}
          </button>
          <button
            type="button"
            onClick={() => {
              setAnalyticsConsent('granted');
              setStatus('granted');
            }}
            className="px-3.5 py-1 text-xs font-semibold text-white bg-[#0B192C] hover:bg-[#C8102E] rounded transition-colors whitespace-nowrap"
          >
            {t('সম্মতি দিন', 'Accept')}
          </button>
        </div>
      </div>
    </div>
  );
};
