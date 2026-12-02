import test from 'node:test';
import assert from 'node:assert/strict';
import {
  classifyArticleFreshness,
  computeHeadlineSimilarity,
  detectExplicitDistrict,
  evaluateEditorialGate,
  normalizeBengaliSearchText,
  scoreSearchMatch,
  toBengaliNumerals,
} from './newsIntelligence';

test('normalizeBengaliSearchText handles common Bengali spelling variants', () => {
  const a = normalizeBengaliSearchText('যশোর ও শরিয়তপুর');
  const b = normalizeBengaliSearchText('জসোর ও সরীয়তপুর');
  assert.equal(a, b);
});

test('scoreSearchMatch finds articles despite Bengali phonetic spelling differences', () => {
  const score = scoreSearchMatch('জসোর', {
    title: 'যশোরের অর্থনৈতিক অঞ্চলে নতুন বিনিয়োগ',
    summary: 'বাণিজ্য মন্ত্রণালয়ের নতুন পরিকল্পনা ঘোষণা',
    category: 'অর্থনীতি ও বাণিজ্য',
  });
  assert.ok(score > 20, `Expected positive score, got ${score}`);
});

test('computeHeadlineSimilarity clusters duplicate/same-event news accurately', () => {
  const sim = computeHeadlineSimilarity(
    'ঢাকায় মেট্রোরেল চলাচলে নতুন সময়সূচি ঘোষণা',
    'ঢাকায় মেট্রোরেল চলাচলের নতুন সময়সূচি ঘোষণা করেছে কর্তৃপক্ষ'
  );
  assert.ok(sim >= 0.45, `Expected similarity >= 0.45, got ${sim}`);

  const diff = computeHeadlineSimilarity(
    'ঢাকায় মেট্রোরেল চলাচলে নতুন সময়সূচি ঘোষণা',
    'মিরপুরে বাংলাদেশ ও নিউজিল্যান্ড টেস্ট ম্যাচ শুরু'
  );
  assert.ok(diff < 0.25, `Expected low similarity for unrelated stories, got ${diff}`);
});

test('evaluateEditorialGate flags breaking and sensitive news for human editorial review', () => {
  const electionCheck = evaluateEditorialGate({
    title: 'জাতীয় নির্বাচন সামনে রেখে নতুন রোডম্যাপ আলোচনা',
    categoryId: 'politics',
  });
  assert.equal(electionCheck.requiresHumanReview, true);
  assert.ok(electionCheck.reasons.length > 0);

  const techCheck = evaluateEditorialGate({
    title: 'বাংলাদেশি শিক্ষার্থীদের তৈরি নতুন সৌরচালিত রোবট প্রদর্শনী',
    categoryId: 'technology',
  });
  assert.equal(techCheck.requiresHumanReview, false);
});

test('detectExplicitDistrict returns district only when explicitly evidenced in text', () => {
  const hit = detectExplicitDistrict('গাজীপুরের শিল্পাঞ্চলে পরিবেশবান্ধব কারখানা স্থাপন');
  assert.equal(hit.districtId, 'gazipur');
  assert.equal(hit.divisionId, 'dhaka');

  const miss = detectExplicitDistrict('বিশ্ববাজারে জ্বালানি তেলের দামে নতুন পরিবর্তন');
  assert.equal(miss.districtId, null);
  assert.equal(miss.divisionId, null);
});

test('classifyArticleFreshness distinguishes fresh, updated, and archive stories', () => {
  const now = Date.UTC(2026, 11, 1, 12, 0, 0);
  const twoHoursAgo = new Date(now - 2 * 3600 * 1000).toISOString();
  const fiveDaysAgo = new Date(now - 5 * 24 * 3600 * 1000).toISOString();
  const oneHourAgo = new Date(now - 1 * 3600 * 1000).toISOString();

  assert.equal(classifyArticleFreshness(twoHoursAgo, null, now), 'fresh');
  assert.equal(classifyArticleFreshness(fiveDaysAgo, oneHourAgo, now), 'updated');
  assert.equal(classifyArticleFreshness(fiveDaysAgo, null, now), 'archive');
});

test('toBengaliNumerals converts ASCII digits to Bengali numerals', () => {
  assert.equal(toBengaliNumerals('2026-12-01'), '২০২৬-১২-০১');
});
