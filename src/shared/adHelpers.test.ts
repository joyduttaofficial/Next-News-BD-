import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatLiveHeaderDateTime,
  selectCreativesForViewport,
  validateAdImageUpload,
  type AdCreativeItem,
} from './adHelpers';

test('validateAdImageUpload accepts valid PNG/JPEG/WEBP and rejects SVG or oversized files', () => {
  assert.deepEqual(
    validateAdImageUpload({ mimeType: 'image/png', byteLength: 102400, width: 728, height: 90 }),
    { ok: true }
  );
  const svg = validateAdImageUpload({ mimeType: 'image/svg+xml', byteLength: 2048 });
  assert.equal(svg.ok, false);
  const tooLarge = validateAdImageUpload({ mimeType: 'image/jpeg', byteLength: 6 * 1024 * 1024 });
  assert.equal(tooLarge.ok, false);
});

test('selectCreativesForViewport prioritizes mobile or desktop creatives with fallback', () => {
  const items: AdCreativeItem[] = [
    { id: 'c1', url: '/ad-uploads/desk.png', sizePreset: '970x250', width: 970, height: 250, device: 'desktop' },
    { id: 'c2', url: '/ad-uploads/mob.png', sizePreset: '320x100', width: 320, height: 100, device: 'mobile' },
    { id: 'c3', url: '/ad-uploads/all.webp', sizePreset: '300x250', width: 300, height: 250, device: 'all' },
  ];

  const desktopOnly = selectCreativesForViewport(items, false);
  assert.deepEqual(desktopOnly.map((i) => i.id), ['c1', 'c3']);

  const mobileOnly = selectCreativesForViewport(items, true);
  assert.deepEqual(mobileOnly.map((i) => i.id), ['c2', 'c3']);

  // Fallback when only desktop creatives exist on mobile
  const fallback = selectCreativesForViewport([items[0]], true);
  assert.deepEqual(fallback.map((i) => i.id), ['c1']);
});

test('formatLiveHeaderDateTime formats Asia/Dhaka date and time for bn and en', () => {
  const sample = new Date('2026-12-02T10:30:45Z');
  const en = formatLiveHeaderDateTime(sample, 'en');
  const bn = formatLiveHeaderDateTime(sample, 'bn');
  assert.ok(en.dateLabel.includes('2026'));
  assert.ok(en.timeLabel.includes(':'));
  assert.ok(bn.dateLabel.length > 0 && bn.timeLabel.length > 0);
});
