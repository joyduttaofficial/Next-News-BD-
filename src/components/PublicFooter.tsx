import React from 'react';
import { useLanguage } from '../contexts/LanguageContext';
import { navigateTo } from '../utils/clientApi';

export const PublicFooter: React.FC = () => {
  const { t } = useLanguage();
  const linkClass =
    'text-sm text-slate-600 dark:text-slate-400 hover:text-[#C8102E] dark:hover:text-rose-400 transition-colors';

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
        <div className="md:col-span-2">
          <div className="flex items-center gap-2.5 mb-3">
            <span className="font-display text-xl font-extrabold tracking-tight text-[#0B192C] dark:text-white">
              NEXT NEWS <span className="text-[#C8102E]">BD</span>
            </span>
          </div>
          <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed max-w-md mb-4">
            {t(
              'বাংলাদেশের নির্ভরযোগ্য জাতীয় ও আন্তর্জাতিক সংবাদ এগ্রিগেশন এবং মিডিয়া ইন্টেলিজেন্স প্ল্যাটফর্ম। প্রতিটি প্রতিবেদনে মূল প্রকাশকের পূর্ণ স্বীকৃতি ও সরাসরি মূল সংবাদের লিংক সংরক্ষিত থাকে।',
              'Bangladesh’s trusted national and international news aggregation and media intelligence platform. Every report preserves full original publisher attribution and direct source links.'
            )}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-500">
            {t(
              'সময় প্রদর্শিত হচ্ছে বাংলাদেশ মান সময়ে (Asia/Dhaka · BST)',
              'All timestamps displayed in Bangladesh Standard Time (Asia/Dhaka · BST)'
            )}
          </p>
        </div>

        <div>
          <h3 className="text-sm font-bold text-slate-900 dark:text-white mb-3">
            {t('প্রতিষ্ঠান ও নীতিমালা', 'Organization & Policies')}
          </h3>
          <ul className="space-y-2">
            <li>{navLink('/about', t('আমাদের সম্পর্কে', 'About Us'))}</li>
            <li>{navLink('/editorial-policy', t('সম্পাদকীয় ও এআই নীতিমালা', 'Editorial & AI Policy'))}</li>
            <li>{navLink('/sources', t('সংবাদ সূত্র ও পার্টনারশিপ', 'News Sources & Partnerships'))}</li>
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
            <li>{navLink('/admin/login', t('সুপার এডমিন লগইন', 'Super Admin Login'))}</li>
          </ul>
        </div>
      </div>

      <div className="border-t border-slate-200 dark:border-slate-800 py-5 px-4">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400 text-center sm:text-left">
          <span>
            {t(
              '© ২০২৬ Next News BD | প্রতিষ্ঠাতা: জয় দত্ত | কারিগরি সহযোগিতায় (Powered By): মডার্ন ইনোভিক্স (Modern Innovix), যশোর, বাংলাদেশ।',
              '© 2026 Next News BD | Founder: Joy Dutta | Powered By: Modern Innovix, Jashore, Bangladesh.'
            )}
          </span>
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
