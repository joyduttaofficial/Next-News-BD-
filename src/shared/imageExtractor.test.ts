import assert from 'node:assert/strict';
import test from 'node:test';
import {
  extractImageFromRssItem,
  extractOgImageFromHtml,
  normalizeSafeImageUrl,
} from './imageExtractor';

test('normalizeSafeImageUrl rejects tracking pixels, data URIs, and invalid badges', () => {
  assert.equal(normalizeSafeImageUrl('data:image/png;base64,AAA'), null);
  assert.equal(normalizeSafeImageUrl('https://example.com/1x1.gif'), null);
  assert.equal(normalizeSafeImageUrl('https://bangla.thedailystar.net/themes/custom/swallow/images/google_news.svg'), null);
  assert.equal(
    normalizeSafeImageUrl('//media.prothomalo.com/prothomalo-bangla/photo.jpg'),
    'https://media.prothomalo.com/prothomalo-bangla/photo.jpg'
  );
  assert.equal(
    normalizeSafeImageUrl('/uploads/news/lead.jpg', 'https://www.channelionline.com/article-1'),
    'https://www.channelionline.com/uploads/news/lead.jpg'
  );
});

test('extractImageFromRssItem prioritizes enclosure, then media:content, then media:thumbnail, then HTML img', () => {
  const fromEnclosure = extractImageFromRssItem(
    {
      link: 'https://www.dhakatribune.com/bangladesh/123',
      enclosure: { url: 'https://cdn.dhakatribune.com/hero.jpg', type: 'image/jpeg' },
      mediaThumbnail: [{ $: { url: 'https://cdn.dhakatribune.com/thumb.jpg' } }],
    },
    'ঢাকা ট্রিবিউন'
  );
  assert.equal(fromEnclosure.imageUrl, 'https://cdn.dhakatribune.com/hero.jpg');
  assert.equal(fromEnclosure.imageSourceType, 'rss_enclosure');
  assert.equal(fromEnclosure.imageCredit, 'ঢাকা ট্রিবিউন');

  const fromMedia = extractImageFromRssItem(
    {
      link: 'https://www.prothomalo.com/story',
      mediaContent: [{ $: { url: 'https://media.prothomalo.com/story.jpg', medium: 'image' }, 'media:title': 'ঢাকায় সংবাদ সম্মেলন' }],
    },
    'প্রথম আলো'
  );
  assert.equal(fromMedia.imageUrl, 'https://media.prothomalo.com/story.jpg');
  assert.equal(fromMedia.imageSourceType, 'media_content');
  assert.equal(fromMedia.imageCaption, 'ঢাকায় সংবাদ সম্মেলন');

  const fromHtml = extractImageFromRssItem(
    {
      link: 'https://www.channelionline.com/story',
      contentEncoded: '<p>টেক্সট</p><img src="https://www.channelionline.com/wp-content/uploads/2026/12/news.jpg" alt="বন্দর কার্যক্রম" />',
    },
    'চ্যানেল আই অনলাইন'
  );
  assert.equal(fromHtml.imageUrl, 'https://www.channelionline.com/wp-content/uploads/2026/12/news.jpg');
  assert.equal(fromHtml.imageSourceType, 'rss_html_img');
  assert.equal(fromHtml.imageCaption, 'বন্দর কার্যক্রম');
});

test('extractOgImageFromHtml parses Open Graph image and alt attributes safely', () => {
  const html = `
    <html>
      <head>
        <title>Test Article</title>
        <meta property="og:image" content="https://www.jagonews24.com/media/imgAllNew/BG/2026/news-photo.jpg" />
        <meta property="og:image:alt" content="জাতীয় সংসদে বাজেট অধিবেশন" />
      </head>
      <body><p>Body</p></body>
    </html>
  `;
  const res = extractOgImageFromHtml(html, 'https://www.jagonews24.com/national/news/1', 'জাগো নিউজ২৪');
  assert.equal(res.imageUrl, 'https://www.jagonews24.com/media/imgAllNew/BG/2026/news-photo.jpg');
  assert.equal(res.imageSourceType, 'og_image');
  assert.equal(res.imageCaption, 'জাতীয় সংসদে বাজেট অধিবেশন');
  assert.equal(res.imageCredit, 'জাগো নিউজ২৪');
});
