import React from 'react';
import { Radio } from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';
import type { Article } from '../types/news';
import { navigateTo } from '../utils/clientApi';

interface BreakingTickerProps {
  articles: Article[];
}

export const BreakingTicker: React.FC<BreakingTickerProps> = ({ articles }) => {
  const { t, formatTime } = useLanguage();
  const breaking = articles.filter((a) => a.is_breaking);
  const items = breaking.length > 0 ? breaking : articles.slice(0, 5);

  if (items.length === 0) return null;

  return (
    <div
      className="bg-[#0B192C] text-white border-b border-slate-800"
      role="region"
      aria-label={t('ব্রেকিং নিউজ টিকার', 'Breaking News Ticker')}
    >
      <div className="max-w-7xl mx-auto px-4 flex items-center h-10 overflow-hidden gap-4">
        <div className="flex items-center gap-2 bg-[#C8102E] px-3 py-1 rounded text-xs font-bold tracking-wide whitespace-nowrap shrink-0">
          <Radio className="w-3.5 h-3.5" aria-hidden="true" />
          <span>{breaking.length > 0 ? t('সর্বশেষ ব্রেকিং', 'BREAKING') : t('প্রধান শিরোনাম', 'TOP HEADLINES')}</span>
        </div>

        <div className="flex-1 overflow-hidden relative px-1 [mask-image:linear-gradient(to_right,transparent,black_16px,black_calc(100%-16px),transparent)]">
          <div className="animate-ticker flex items-center gap-8 pl-2">
            {[...items, ...items].map((item, idx) => (
              <a
                key={`${item.id}-${idx}`}
                href={`/article/${item.id}`}
                onClick={(e) => {
                  e.preventDefault();
                  navigateTo(`/article/${item.id}`);
                }}
                className="inline-flex items-center gap-2.5 text-sm text-slate-100 hover:text-amber-300 transition-colors whitespace-nowrap"
              >
                <span className="font-semibold">{item.title}</span>
                <span className="text-xs text-slate-400 tabular-nums">
                  ({item.publisher_name} · {formatTime(item.published_at, 'time')})
                </span>
              </a>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
