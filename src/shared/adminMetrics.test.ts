import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeAiPipelineStats,
  computeCategoryDistribution,
  computePendingActionCounts,
} from './adminMetrics';

test('computePendingActionCounts clamps negatives and sums totalPending accurately', () => {
  const res = computePendingActionCounts({
    pendingReviews: 4,
    unreadContacts: -2,
    pendingAdInquiries: 3,
    pendingCorrections: 1,
    degradedFeeds: 2,
  });

  assert.equal(res.pendingReviews, 4);
  assert.equal(res.unreadContacts, 0);
  assert.equal(res.pendingAdInquiries, 3);
  assert.equal(res.pendingCorrections, 1);
  assert.equal(res.degradedFeeds, 2);
  assert.equal(res.totalPending, 10);
});

test('computePendingActionCounts handles empty input gracefully', () => {
  const res = computePendingActionCounts({});
  assert.equal(res.totalPending, 0);
});

test('computeCategoryDistribution resolves Bengali/English labels, sorts descending, and computes percentages', () => {
  const items = computeCategoryDistribution([
    { category_id: 'sports', count: 25 },
    { category_id: 'bangladesh', count: 50 },
    { category_id: 'economy', count: 25 },
    { category_id: 'empty_cat', count: 0 },
  ]);

  assert.equal(items.length, 3);
  assert.equal(items[0].categoryId, 'bangladesh');
  assert.equal(items[0].nameBn, 'বাংলাদেশ');
  assert.equal(items[0].nameEn, 'Bangladesh');
  assert.equal(items[0].sharePct, 50);
  assert.equal(items[0].barPct, 100);
  assert.equal(items[1].sharePct, 25);
  assert.equal(items[1].barPct, 50);
});

test('computeAiPipelineStats computes coverage percentages and readiness bands', () => {
  const emptyStats = computeAiPipelineStats({
    totalArticles: 0,
    aiSummarizedCount: 0,
    withImagesCount: 0,
    multiSourceClustersCount: 0,
  });
  assert.equal(emptyStats.readiness, 'empty');
  assert.equal(emptyStats.aiCoveragePct, 0);

  const needsWork = computeAiPipelineStats({
    totalArticles: 200,
    aiSummarizedCount: 20,
    withImagesCount: 150,
    multiSourceClustersCount: 12,
  });
  assert.equal(needsWork.readiness, 'needs_enrichment');
  assert.equal(needsWork.aiCoveragePct, 10);
  assert.equal(needsWork.originalImagePct, 75);
  assert.equal(needsWork.unSummarizedCount, 180);

  const optimal = computeAiPipelineStats({
    totalArticles: 100,
    aiSummarizedCount: 80,
    withImagesCount: 90,
    multiSourceClustersCount: 8,
  });
  assert.equal(optimal.readiness, 'optimal');
  assert.equal(optimal.aiCoveragePct, 80);
});
