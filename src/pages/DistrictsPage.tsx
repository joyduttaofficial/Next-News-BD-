import React, { useMemo, useState } from 'react';
import { MapPin } from 'lucide-react';
import { ArticleCard } from '../components/ArticleCard';
import { useLanguage } from '../contexts/LanguageContext';
import { BD_DISTRICTS, BD_DIVISIONS, NEWS_CATEGORIES } from '../shared/bangladeshData';
import type { PublicBootstrapData } from '../types/news';

interface DistrictsPageProps {
  data: PublicBootstrapData;
}

export const DistrictsPage: React.FC<DistrictsPageProps> = ({ data }) => {
  const { lang, t, num } = useLanguage();
  const initialParams = new URLSearchParams(window.location.search);
  const [selectedDivision, setSelectedDivision] = useState<string>(
    initialParams.get('division') || 'all'
  );
  const [selectedDistrict, setSelectedDistrict] = useState<string>(
    initialParams.get('district') || 'all'
  );
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [selectedPublisher, setSelectedPublisher] = useState<string>('all');

  const availableDistricts = useMemo(() => {
    if (selectedDivision === 'all') return BD_DISTRICTS;
    return BD_DISTRICTS.filter((d) => d.divisionId === selectedDivision);
  }, [selectedDivision]);

  const districtArticles = useMemo(() => {
    return data.articles.filter((art) => {
      // Only show articles with verified explicit district/division location
      if (!art.division_id && !art.district_id) return false;
      if (selectedDivision !== 'all' && art.division_id !== selectedDivision) return false;
      if (selectedDistrict !== 'all' && art.district_id !== selectedDistrict) return false;
      if (selectedCategory !== 'all' && art.category_id !== selectedCategory) return false;
      if (selectedPublisher !== 'all' && art.publisher_id !== selectedPublisher) return false;
      return true;
    });
  }, [data.articles, selectedDivision, selectedDistrict, selectedCategory, selectedPublisher]);

  return (
    <main className="max-w-7xl mx-auto px-4 py-8 space-y-8">
      <div className="border-b border-slate-200 dark:border-slate-800 pb-5">
        <div className="flex items-center gap-2 text-xs font-semibold text-[#C8102E] mb-1">
          <MapPin className="w-4 h-4" aria-hidden="true" />
          <span>{t('৮ বিভাগ · ৬৪ জেলা · অবস্থান-যাচাইকৃত সংবাদ', '8 Divisions · 64 Districts · Location-Verified News')}</span>
        </div>
        <h1 className="text-2xl md:text-3xl font-bold text-slate-900 dark:text-white">
          {t('বাংলাদেশের ৬৪ জেলার সংবাদ', 'News Across All 64 Districts of Bangladesh')}
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400 mt-1">
          {t(
            'কেবল মূল প্রতিবেদনে স্পষ্টভাবে প্রমাণিত জেলা ও বিভাগের সংবাদই এখানে প্রদর্শিত হয়।',
            'Only reports with explicitly verified district or division attribution appear here.'
          )}
        </p>
      </div>

      {/* Division Selector */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => {
            setSelectedDivision('all');
            setSelectedDistrict('all');
          }}
          className={`px-3.5 py-2 text-xs font-semibold rounded-md transition-colors ${
            selectedDivision === 'all'
              ? 'bg-[#0B192C] text-white'
              : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200'
          }`}
        >
          {t('সকল বিভাগ (৮)', 'All Divisions (8)')}
        </button>
        {BD_DIVISIONS.map((div) => (
          <button
            key={div.id}
            type="button"
            onClick={() => {
              setSelectedDivision(div.id);
              setSelectedDistrict('all');
            }}
            className={`px-3.5 py-2 text-xs font-semibold rounded-md transition-colors ${
              selectedDivision === div.id
                ? 'bg-[#C8102E] text-white'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200'
            }`}
          >
            {lang === 'en' ? div.nameEn : div.nameBn}
          </button>
        ))}
      </div>

      {/* Filters Row */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 p-4 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg">
        <div>
          <label htmlFor="district-select" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
            {t(`জেলা নির্বাচন করুন (${num(availableDistricts.length)}টি)`, `Select District (${num(availableDistricts.length)})`)}
          </label>
          <select
            id="district-select"
            value={selectedDistrict}
            onChange={(e) => setSelectedDistrict(e.target.value)}
            className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md"
          >
            <option value="all">{t('সকল জেলা', 'All Districts')}</option>
            {availableDistricts.map((d) => (
              <option key={d.id} value={d.id}>
                {lang === 'en' ? `${d.nameEn} (${d.nameBn})` : `${d.nameBn} (${d.nameEn})`}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="dist-cat-select" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
            {t('বিভাগীয় ক্যাটাগরি', 'Category')}
          </label>
          <select
            id="dist-cat-select"
            value={selectedCategory}
            onChange={(e) => setSelectedCategory(e.target.value)}
            className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md"
          >
            <option value="all">{t('সকল ক্যাটাগরি', 'All Categories')}</option>
            {NEWS_CATEGORIES.filter((c) => c.id !== 'latest' && c.id !== 'top').map((c) => (
              <option key={c.id} value={c.id}>
                {lang === 'en' ? c.nameEn : c.nameBn}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="dist-pub-select" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
            {t('সংবাদমাধ্যম', 'Publisher')}
          </label>
          <select
            id="dist-pub-select"
            value={selectedPublisher}
            onChange={(e) => setSelectedPublisher(e.target.value)}
            className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-md"
          >
            <option value="all">{t('সকল প্রকাশক', 'All Publishers')}</option>
            {data.publishers.map((p) => (
              <option key={p.id} value={p.id}>
                {lang === 'en' ? p.name : p.name_bn}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* 64 District Quick Chips */}
      <div className="flex flex-wrap gap-1.5">
        {availableDistricts.map((dist) => (
          <button
            key={dist.id}
            type="button"
            onClick={() => setSelectedDistrict(selectedDistrict === dist.id ? 'all' : dist.id)}
            className={`px-2.5 py-1 text-xs rounded border transition-colors ${
              selectedDistrict === dist.id
                ? 'bg-[#0B192C] text-white border-[#0B192C]'
                : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-slate-400'
            }`}
          >
            {lang === 'en' ? dist.nameEn : dist.nameBn}
          </button>
        ))}
      </div>

      {/* Results */}
      {districtArticles.length === 0 ? (
        <div className="p-10 text-center border border-slate-200 dark:border-slate-800 rounded-lg">
          <p className="text-slate-600 dark:text-slate-400">
            {t(
              'নির্বাচিত জেলা বা ফিল্টারের জন্য এই মুহূর্তে কোনো সংবাদ পাওয়া যায়নি। অন্য জেলা নির্বাচন করে দেখুন অথবা লাইভ সংগ্রহ চালান।',
              'No news found for the selected district or filter right now. Please select another district.'
            )}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {districtArticles.map((art) => {
            const distMeta = BD_DISTRICTS.find((d) => d.id === art.district_id);
            return (
              <ArticleCard
                key={art.id}
                article={art}
                categoryLabel={distMeta ? (lang === 'en' ? distMeta.nameEn : distMeta.nameBn) : undefined}
              />
            );
          })}
        </div>
      )}
    </main>
  );
};
