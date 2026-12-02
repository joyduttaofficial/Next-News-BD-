import React, { useState } from 'react';
import { ExternalLink, Newspaper } from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';
import type { Article } from '../types/news';
import { navigateTo, trackLinkClick } from '../utils/clientApi';

interface ArticleCardProps {
  article: Article;
  variant?: 'lead' | 'standard' | 'compact';
  categoryLabel?: string;
}

export const ArticleCard: React.FC<ArticleCardProps> = ({
  article,
  variant = 'standard',
  categoryLabel,
}) => {
  const { t, formatTime } = useLanguage();
  const [imgError, setImgError] = useState(false);
  const showImage = Boolean(article.image_url && !article.image_broken && !imgError);
  const publisherHref = `/publishers/${article.publisher_slug || article.publisher_id}`;

  const openArticle = (e: React.MouseEvent) => {
    e.preventDefault();
    navigateTo(`/article/${article.id}`);
  };

  const openPublisher = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    navigateTo(publisherHref);
  };

  const handleOutboundClick = () => {
    trackLinkClick({
      targetUrl: article.original_url,
      articleId: article.id,
      publisherId: article.publisher_id,
      categoryId: article.category_id,
    });
  };

  if (variant === 'compact') {
    return (
      <article className="py-3.5 border-b border-slate-200 dark:border-slate-800 last:border-b-0">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400 mb-1 tabular-nums">
          <a
            href={publisherHref}
            onClick={openPublisher}
            className="font-semibold text-slate-700 dark:text-slate-300 hover:text-[#C8102E] transition-colors"
          >
            {article.publisher_name}
          </a>
          <span aria-hidden="true">·</span>
          <span>{formatTime(article.published_at, 'short')}</span>
          {article.is_breaking && (
            <>
              <span aria-hidden="true">·</span>
              <span className="font-bold text-[#C8102E] dark:text-rose-400">{t('ব্রেকিং', 'Breaking')}</span>
            </>
          )}
        </div>
        <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100 leading-snug headline-balance">
          <a
            href={`/article/${article.id}`}
            onClick={openArticle}
            className="hover:text-[#C8102E] dark:hover:text-rose-400 transition-colors"
          >
            {article.title}
          </a>
        </h3>
      </article>
    );
  }

  return (
    <article className="group flex flex-col bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden transition-colors hover:border-slate-300 dark:hover:border-slate-700">
      {variant === 'lead' || showImage ? (
        <a
          href={`/article/${article.id}`}
          onClick={openArticle}
          className={`block relative overflow-hidden bg-slate-100 dark:bg-slate-800 ${
            variant === 'lead' ? 'aspect-video' : 'aspect-[4/3]'
          }`}
        >
          {showImage ? (
            <>
              <img
                src={article.image_url!}
                alt={article.image_caption || article.title}
                loading="lazy"
                decoding="async"
                referrerPolicy="no-referrer"
                onError={() => setImgError(true)}
                className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
              />
              <span className="sr-only">
                {t('ছবি সূত্র:', 'Photo credit:')} {article.image_credit || article.publisher_name}
              </span>
            </>
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center p-6 bg-gradient-to-br from-[#0B192C] to-slate-800 text-slate-200">
              <div className="w-12 h-12 rounded-md border border-slate-600/70 bg-slate-900/60 flex items-center justify-center mb-3">
                <Newspaper className="w-6 h-6 text-slate-300" aria-hidden="true" />
              </div>
              <span className="text-sm font-bold text-white text-center">{article.publisher_name}</span>
              <span className="text-[11px] text-slate-400 text-center mt-1">
                {t('মূল প্রকাশকের অনুমোদিত সংবাদ প্রতিবেদন', 'Verified report from original publisher')}
              </span>
            </div>
          )}
        </a>
      ) : (
        <div className="px-4 pt-4 pb-0 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
          <span className="inline-flex items-center gap-1.5 font-semibold text-[#0B192C] dark:text-slate-300">
            <Newspaper className="w-3.5 h-3.5 text-[#C8102E]" aria-hidden="true" />
            <span>{article.publisher_name}</span>
          </span>
          <span>{t('প্রকাশক স্বীকৃত সংবাদ', 'Publisher Attributed')}</span>
        </div>
      )}

      <div className="p-4 md:p-5 flex-1 flex flex-col justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400 mb-2 tabular-nums">
            {article.is_breaking && (
              <>
                <span className="font-bold text-[#C8102E] dark:text-rose-400">
                  {t('ব্রেকিং নিউজ', 'Breaking News')}
                </span>
                <span aria-hidden="true">·</span>
              </>
            )}
            {categoryLabel && (
              <>
                <span className="font-medium text-slate-700 dark:text-slate-300">{categoryLabel}</span>
                <span aria-hidden="true">·</span>
              </>
            )}
            <a
              href={publisherHref}
              onClick={openPublisher}
              className="font-semibold text-[#0B192C] dark:text-slate-200 hover:text-[#C8102E] transition-colors"
            >
              {article.publisher_name}
            </a>
            <span aria-hidden="true">·</span>
            <span>{formatTime(article.published_at, 'short')}</span>
          </div>

          <h3
            className={`font-bold text-slate-900 dark:text-slate-50 leading-snug headline-balance mb-2.5 ${
              variant === 'lead' ? 'text-2xl md:text-3xl' : 'text-lg'
            }`}
          >
            <a
              href={`/article/${article.id}`}
              onClick={openArticle}
              className="hover:text-[#C8102E] dark:hover:text-rose-400 transition-colors"
            >
              {article.title}
            </a>
          </h3>

          {article.ai_summary && (
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed line-clamp-3 mb-3">
              {article.ai_labelled && (
                <span className="font-semibold text-slate-800 dark:text-slate-200">
                  {t('এআই সারসংক্ষেপ: ', 'AI Summary: ')}
                </span>
              )}
              {article.ai_summary}
            </p>
          )}
        </div>

        <div className="pt-3 mt-auto border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2 text-xs">
          <button
            type="button"
            onClick={() => navigateTo(`/article/${article.id}`)}
            className="font-semibold text-[#0B192C] dark:text-slate-200 hover:text-[#C8102E] dark:hover:text-rose-400 transition-colors whitespace-nowrap"
          >
            {t('বিস্তারিত ও বিশ্লেষণ →', 'Details & Analysis →')}
          </button>

          <a
            href={article.original_url}
            target="_blank"
            rel="noopener noreferrer"
            onClick={handleOutboundClick}
            className="inline-flex items-center gap-1 font-medium text-slate-600 dark:text-slate-400 hover:text-[#C8102E] dark:hover:text-rose-400 transition-colors whitespace-nowrap"
          >
            <span>{t('মূল সংবাদ পড়ুন', 'Read Original')}</span>
            <ExternalLink className="w-3 h-3" aria-hidden="true" />
          </a>
        </div>
      </div>
    </article>
  );
};
