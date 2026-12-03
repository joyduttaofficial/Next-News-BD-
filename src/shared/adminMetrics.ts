import { NEWS_CATEGORIES } from './bangladeshData';

export interface AdminActionCountsInput {
  pendingReviews?: number;
  unreadContacts?: number;
  pendingAdInquiries?: number;
  pendingCorrections?: number;
  degradedFeeds?: number;
}

export interface AdminActionCounts {
  pendingReviews: number;
  unreadContacts: number;
  pendingAdInquiries: number;
  pendingCorrections: number;
  degradedFeeds: number;
  totalPending: number;
}

function clampCount(n: number | undefined): number {
  if (typeof n !== 'number' || !Number.isFinite(n) || n <= 0) return 0;
  return Math.floor(n);
}

export function computePendingActionCounts(input: AdminActionCountsInput): AdminActionCounts {
  const pendingReviews = clampCount(input.pendingReviews);
  const unreadContacts = clampCount(input.unreadContacts);
  const pendingAdInquiries = clampCount(input.pendingAdInquiries);
  const pendingCorrections = clampCount(input.pendingCorrections);
  const degradedFeeds = clampCount(input.degradedFeeds);

  return {
    pendingReviews,
    unreadContacts,
    pendingAdInquiries,
    pendingCorrections,
    degradedFeeds,
    totalPending: pendingReviews + unreadContacts + pendingAdInquiries + pendingCorrections + degradedFeeds,
  };
}

export interface CategoryDistributionItem {
  categoryId: string;
  nameBn: string;
  nameEn: string;
  count: number;
  sharePct: number;
  barPct: number;
}

const categoryLookup = new Map(NEWS_CATEGORIES.map((c) => [c.id, c]));

export function computeCategoryDistribution(
  rows: Array<{ category_id: string; count: number }>,
  limit = 10
): CategoryDistributionItem[] {
  const validRows = rows
    .filter((r) => typeof r.category_id === 'string' && r.category_id.trim().length > 0 && clampCount(r.count) > 0)
    .map((r) => ({ categoryId: r.category_id.trim(), count: clampCount(r.count) }))
    .sort((a, b) => b.count - a.count)
    .slice(0, Math.max(1, limit));

  if (validRows.length === 0) return [];

  const total = validRows.reduce((sum, r) => sum + r.count, 0);
  const maxCount = Math.max(1, validRows[0].count);

  return validRows.map((row) => {
    const def = categoryLookup.get(row.categoryId);
    return {
      categoryId: row.categoryId,
      nameBn: def?.nameBn || row.categoryId,
      nameEn: def?.nameEn || row.categoryId,
      count: row.count,
      sharePct: total > 0 ? Number(((row.count / total) * 100).toFixed(1)) : 0,
      barPct: Math.max(6, Math.round((row.count / maxCount) * 100)),
    };
  });
}

export interface AiPipelineStatsInput {
  totalArticles: number;
  aiSummarizedCount: number;
  withImagesCount: number;
  multiSourceClustersCount: number;
}

export interface AiPipelineStats {
  totalArticles: number;
  aiSummarizedCount: number;
  unSummarizedCount: number;
  withImagesCount: number;
  multiSourceClustersCount: number;
  aiCoveragePct: number;
  originalImagePct: number;
  readiness: 'empty' | 'optimal' | 'needs_enrichment';
}

export function computeAiPipelineStats(input: AiPipelineStatsInput): AiPipelineStats {
  const totalArticles = clampCount(input.totalArticles);
  const aiSummarizedCount = Math.min(totalArticles, clampCount(input.aiSummarizedCount));
  const withImagesCount = Math.min(totalArticles, clampCount(input.withImagesCount));
  const multiSourceClustersCount = clampCount(input.multiSourceClustersCount);
  const unSummarizedCount = Math.max(0, totalArticles - aiSummarizedCount);

  const aiCoveragePct = totalArticles > 0 ? Number(((aiSummarizedCount / totalArticles) * 100).toFixed(1)) : 0;
  const originalImagePct = totalArticles > 0 ? Number(((withImagesCount / totalArticles) * 100).toFixed(1)) : 0;

  let readiness: AiPipelineStats['readiness'] = 'empty';
  if (totalArticles > 0) {
    readiness = aiCoveragePct >= 50 ? 'optimal' : 'needs_enrichment';
  }

  return {
    totalArticles,
    aiSummarizedCount,
    unSummarizedCount,
    withImagesCount,
    multiSourceClustersCount,
    aiCoveragePct,
    originalImagePct,
    readiness,
  };
}
