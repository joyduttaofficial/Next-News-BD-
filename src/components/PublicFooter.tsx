import React from 'react';
import { ExternalLink } from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';
import type { PublicBootstrapData } from '../types/news';
import { navigateTo } from '../utils/clientApi';

interface PublicFooterProps {
  data?: PublicBootstrapData;
}

export const PublicFooter: React.FC<PublicFooterProps> = ({ data }) => {
  const { t } = useLanguage();
  const settings = data?.settings || {};

  const siteName = (settings.site_name || 'NEXT NEWS BD').trim() || 'NEXT NEWS BD';
  const brandParts = siteName.split(' ');
  const brandMain = brandParts.length > 1 ? brandParts.slice(0, -1).join(' ') : siteName;
  const brandLast = brandParts.length > 1 ? brandParts[brandParts.length - 1] : '';

  const taglineBn =
    settings.tagline_bn ||
    'বাংলাদেশের নির্ভরযোগ্য জাতীয় ও আন্তর্জাতিক সংবাদ এগ্রিগেশন এবং মিডিয়া ইন্টেলিজেন্স প্ল্যাটফর্ম। প্রতিটি প্রতিবেদনে মূল প্রকাশকের পূর্ণ স্বীকৃতি ও সরাসরি মূল সংবাদের লিংক সংরক্ষিত থাকে।';
  const taglineEn =
    settings.tagline_en ||
    'Bangladesh’s trusted national and international news aggregation and media intelligence platform. Every report preserves full original publisher attribution and direct source links.';

  const showPublishersLink = settings.footer_show_publishers_link !== 'false';
  const showPoweredBy = settings.footer_show_powered_by !== 'false';

  const copyrightBn =
    settings.footer_copyright_bn ||
    (showPoweredBy
      ? '© ২০২৬ Next News BD | প্রতিষ্ঠাতা: জয় দত্ত | কারিগরি সহযোগিতায় (Powered By): মডার্ন ইনোভিক্স (Modern Innovix), যশোর, বাংলাদেশ।'
      : '© ২০২৬ Next News BD | সর্বস্বত্ব সংরক্ষিত।');
  const copyrightEn =
    settings.footer_copyright_en ||
    (showPoweredBy
      ? '© 2026 Next News BD | Founder: Joy Dutta | Powered By: Modern Innovix, Jashore, Bangladesh.'
      : '© 2026 Next News BD | All rights reserved.');

  const socialFacebook = (settings.social_facebook || '').trim();
  const socialX = (settings.social_x || '').trim();
  const socialYoutube = (settings.social_youtube || '').trim();
  const contactEmail = (settings.contact_email || '').trim();
  const officeAddress = t(settings.office_address_bn || '', settings.office_address_en || '');

  const linkClass =
    'text-sm text-slate-600 dark:text-slate-400 hover:text-[var(--brand-accent)] dark:hover:text-rose-400 transition-colors';

  const navLink = (path: string, label: string) => (
    <a
      href={path}
      onClick={(e) => {
        e.preventDefault();
        navigateTo(path);
      }}
      className={linkClass}
    >
      {label}
    </a>
  );

  return (
    <footer className="mt-16 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0B1120]">
      <div className="max-w-7xl mx-auto px-4 py-12 grid grid-cols-1 md:grid-cols-4 gap-8">
        <div className="md:col-span-2 space-y-3">
          <div className="flex items-center gap-2.5">
            <span className="font-display text-xl font-extrabold tracking-tight text-[var(--brand-primary)] dark:text-white">
              {brandMain} {brandLast && <span className="text-[var(--brand-accent)]">{brandLast}</span>}
            </span>
          </div>
          <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed max-w-md">
            {t(taglineBn, taglineEn)}
          </p>
          {(officeAddress || contactEmail) && (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {officeAddress}
              {officeAddress && contactEmail ? ' · ' : ''}
              {contactEmail && (
                <a href={`mailto:${contactEmail}`} className="hover:underline">
                  {contactEmail}
                </a>
              )}
            </p>
          )}
          <p className="text-xs text-slate-500 dark:text-slate-500">
            {t(
              'সময় প্রদর্শিত হচ্ছে বাংলাদেশ মান সময়ে (Asia/Dhaka · BST)',
              'All timestamps displayed in Bangladesh Standard Time (Asia/Dhaka · BST)'
            )}
          </p>
          {(socialFacebook || socialX || socialYoutube) && (
            <div className="flex flex-wrap items-center gap-3 pt-1 text-xs font-semibold">
              {socialFacebook && /^https?:\/\//i.test(socialFacebook) && (
                <a
                  href={socialFacebook}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-slate-600 dark:text-slate-300 hover:text-[var(--brand-accent)]"
                >
                  <span>Facebook</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              )}
              {socialX && /^https?:\/\//i.test(socialX) && (
                <a
                  href={socialX}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-slate-600 dark:text-slate-300 hover:text-[var(--brand-accent)]"
                >
                  <span>X</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              )}
              {socialYoutube && /^https?:\/\//i.test(socialYoutube) && (
                <a
                  href={socialYoutube}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-slate-600 dark:text-slate-300 hover:text-[var(--brand-accent)]"
                >
                  <span>YouTube</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              )}
            </div>
          )}
        </div>

        <div>
          <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-3">
            {t('প্রতিষ্ঠান ও নীতিমালা', 'Organization & Policies')}
          </h3>
          <ul className="space-y-2">
            <li>{navLink('/about', t('আমাদের সম্পর্কে', 'About Us'))}</li>
            <li>{navLink('/editorial-policy', t('সম্পাদকীয় ও এআই নীতিমালা', 'Editorial & AI Policy'))}</li>
            {showPublishersLink && (
              <li>{navLink('/sources', t('সংবাদ সূত্র ও পার্টনারশিপ', 'News Sources & Partnerships'))}</li>
            )}
            <li>{navLink('/corrections', t('সংশোধন ও অপসারণ আবেদন', 'Corrections & Takedown Requests'))}</li>
          </ul>
        </div>

        <div>
          <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-3">
            {t('আইনি, বিজ্ঞাপন ও পরিচালনা', 'Legal, Advertising & Admin')}
          </h3>
          <ul className="space-y-2">
            <li>{navLink('/privacy', t('গোপনীয়তা ও ডেটা সুরক্ষা নীতি', 'Privacy & Data Protection Policy'))}</li>
            <li>{navLink('/terms', t('ব্যবহারের শর্তাবলি', 'Terms of Use'))}</li>
            <li>{navLink('/advertise', t('বিজ্ঞাপন ও স্পন্সরশিপ', 'Advertise & Sponsorship'))}</li>
            <li>{navLink('/contact', t('যোগাযোগ', 'Contact'))}</li>
            <li>{navLink('/admin/login', t('অ্যাডমিন ও স্টাফ লগইন', 'Admin & Staff Login'))}</li>
          </ul>
        </div>
      </div>

      <div className="border-t border-slate-200 dark:border-slate-800 py-5 px-4">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400 text-center sm:text-left">
          <span>{t(copyrightBn, copyrightEn)}</span>
          <span>
            {t(
              'Personal Data Protection Act, 2026 অনুযায়ী গোপনীয়তা-সম্মত বিশ্লেষণ',
              'Privacy-compliant analytics under Personal Data Protection Act, 2026'
            )}
          </span>
        </div>
      </div>
    </footer>
  );
};
