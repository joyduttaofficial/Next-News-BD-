import React, { createContext, useContext, useEffect, useState } from 'react';
import { toBengaliNumerals } from '../shared/newsIntelligence';

export type AppLanguage = 'bn' | 'en';

interface LanguageContextValue {
  lang: AppLanguage;
  setLang: (next: AppLanguage) => void;
  toggleLang: () => void;
  t: (bn: string, en: string) => string;
  num: (value: string | number) => string;
  formatTime: (isoDate: string | Date, mode?: 'full' | 'time' | 'short') => string;
}

const LANG_STORAGE_KEY = 'nextnews_lang';

const LanguageContext = createContext<LanguageContextValue | null>(null);

export function formatLocalizedTime(
  isoDate: string | Date,
  lang: AppLanguage,
  mode: 'full' | 'time' | 'short' = 'full'
): string {
  const date = typeof isoDate === 'string' ? new Date(isoDate) : isoDate;
  if (Number.isNaN(date.getTime())) return '';

  const locale = lang === 'en' ? 'en-US' : 'bn-BD';
  try {
    if (mode === 'time') {
      return new Intl.DateTimeFormat(locale, {
        timeZone: 'Asia/Dhaka',
        hour: '2-digit',
        minute: '2-digit',
      }).format(date);
    }
    if (mode === 'short') {
      return new Intl.DateTimeFormat(locale, {
        timeZone: 'Asia/Dhaka',
        day: 'numeric',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
      }).format(date);
    }
    return (
      new Intl.DateTimeFormat(locale, {
        timeZone: 'Asia/Dhaka',
        year: 'numeric',
        month: 'long',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      }).format(date) + ' (BST)'
    );
  } catch {
    return date.toISOString();
  }
}

export const LanguageProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [lang, setLangState] = useState<AppLanguage>(() => {
    try {
      const saved = localStorage.getItem(LANG_STORAGE_KEY);
      return saved === 'en' ? 'en' : 'bn';
    } catch {
      return 'bn';
    }
  });

  useEffect(() => {
    document.documentElement.lang = lang;
    try {
      localStorage.setItem(LANG_STORAGE_KEY, lang);
    } catch {
      // ignore storage errors
    }
  }, [lang]);

  const setLang = (next: AppLanguage) => setLangState(next);
  const toggleLang = () => setLangState((prev) => (prev === 'bn' ? 'en' : 'bn'));
  const t = (bn: string, en: string) => (lang === 'en' ? en : bn);
  const num = (value: string | number) => (lang === 'en' ? String(value) : toBengaliNumerals(value));
  const formatTime = (isoDate: string | Date, mode: 'full' | 'time' | 'short' = 'full') =>
    formatLocalizedTime(isoDate, lang, mode);

  return (
    <LanguageContext.Provider value={{ lang, setLang, toggleLang, t, num, formatTime }}>
      {children}
    </LanguageContext.Provider>
  );
};

export function useLanguage(): LanguageContextValue {
  const ctx = useContext(LanguageContext);
  if (!ctx) {
    return {
      lang: 'bn',
      setLang: () => {},
      toggleLang: () => {},
      t: (bn) => bn,
      num: (v) => toBengaliNumerals(v),
      formatTime: (isoDate, mode = 'full') => formatLocalizedTime(isoDate, 'bn', mode),
    };
  }
  return ctx;
}
