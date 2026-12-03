import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeSystemHealthStatus,
  DEFAULT_HOMEPAGE_SECTIONS,
  escapeCsvCell,
  escapeXml,
  inferTechEduSubtopic,
  isAdWithinSchedule,
  parseHomepageSections,
  sanitizeHexColor,
} from './platformHelpers';

test('isAdWithinSchedule validates Asia/Dhaka YYYY-MM-DD windows accurately', () => {
  assert.equal(isAdWithinSchedule('2026-11-01', '2026-12-31', '2026-12-02'), true);
  assert.equal(isAdWithinSchedule('2026-12-03', '2026-12-31', '2026-12-02'), false);
  assert.equal(isAdWithinSchedule('2026-10-01', '2026-12-01', '2026-12-02'), false);
  assert.equal(isAdWithinSchedule(null, null, '2026-12-02'), true);
});

test('inferTechEduSubtopic classifies technology and education sub-verticals deterministically', () => {
  assert.equal(
    inferTechEduSubtopic('technology', 'OpenAI releases new LLM reasoning model for developers'),
    'ai'
  );
  assert.equal(
    inferTechEduSubtopic('technology', 'Critical ransomware cybersecurity breach affects banking systems'),
    'cybersecurity'
  );
  assert.equal(
    inferTechEduSubtopic('education', 'Chevening and Fulbright scholarships open for Bangladeshi graduates'),
    'scholarships'
  );
  assert.equal(
    inferTechEduSubtopic('education', 'Oxford and Cambridge announce joint climate research fellowship'),
    'global_universities'
  );
  assert.equal(inferTechEduSubtopic('sports', 'Cricket match report'), null);
});

test('computeSystemHealthStatus never returns healthy when real checks fail', () => {
  const degraded = computeSystemHealthStatus({
    dbOk: true,
    dbLatencyMs: 12,
    storageWritable: true,
    activePublishers: 23,
    failedPublishers: 2,
    recent5xxCount: 0,
    rssWorkerStale: false,
  });
  assert.equal(degraded.status, 'degraded');
  assert.ok(degraded.warnings.length > 0);

  const critical = computeSystemHealthStatus({
    dbOk: false,
    dbLatencyMs: 0,
    storageWritable: true,
    activePublishers: 23,
    failedPublishers: 0,
    recent5xxCount: 0,
    rssWorkerStale: false,
  });
  assert.equal(critical.status, 'critical');

  const healthy = computeSystemHealthStatus({
    dbOk: true,
    dbLatencyMs: 5,
    storageWritable: true,
    activePublishers: 23,
    failedPublishers: 0,
    recent5xxCount: 0,
    rssWorkerStale: false,
  });
  assert.equal(healthy.status, 'healthy');
  assert.equal(healthy.warnings.length, 0);
});

test('escapeCsvCell neutralizes formula injection and escapeXml escapes XML entities', () => {
  assert.equal(escapeCsvCell('=CMD|"/c calc"!A0'), '"\'=CMD|""/c calc""!A0"');
  assert.equal(escapeCsvCell('+SUM(A1:A2)'), '"\'+SUM(A1:A2)"');
  assert.equal(escapeXml('https://example.com/?a=1&b=<tag>'), 'https://example.com/?a=1&amp;b=&lt;tag&gt;');
});

test('parseHomepageSections preserves defaults and order while sanitizing invalid hex colors', () => {
  const custom = parseHomepageSections(JSON.stringify([{ id: 'hero', enabled: false }, { id: 'live_search', enabled: true }]));
  assert.equal(custom[0].id, 'hero');
  assert.equal(custom[0].enabled, false);
  assert.equal(custom[1].id, 'live_search');
  assert.ok(custom.length >= 9);
  assert.equal(sanitizeHexColor('#C8102E', '#000000'), '#C8102E');
  assert.equal(sanitizeHexColor('javascript:alert(1)', '#0B192C'), '#0B192C');
});

test('DEFAULT_HOMEPAGE_SECTIONS keeps editorial sections at the top and places coverage_stats and quick_actions at the bottom', () => {
  const ids = DEFAULT_HOMEPAGE_SECTIONS.map((s) => s.id);
  assert.ok(ids.indexOf('hero') < ids.indexOf('coverage_stats'));
  assert.ok(ids.indexOf('category_sections') < ids.indexOf('coverage_stats'));
  assert.ok(ids.indexOf('more_publishers') < ids.indexOf('coverage_stats'));
  assert.ok(ids.indexOf('more_publishers') < ids.indexOf('quick_actions'));
});
