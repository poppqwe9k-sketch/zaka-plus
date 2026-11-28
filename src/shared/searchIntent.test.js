import test from 'node:test';
import assert from 'node:assert/strict';
import {
  analyzeMultiPlatformSearchIntent,
  buildMultiPlatformSearchDirective,
  classifySourcePlatform,
  extractUrlsFromText
} from './searchIntent.js';

test('extractUrlsFromText extracts unique clean http(s) URLs without trailing punctuation', () => {
  const urls = extractUrlsFromText(
    'شاهد هذا الفيديو https://www.youtube.com/watch?v=dQw4w9WgXcQ، واقرأ المقال (https://example.com/news?id=5).'
  );
  assert.deepEqual(urls, [
    'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
    'https://example.com/news?id=5'
  ]);
  assert.deepEqual(extractUrlsFromText('javascript:alert(1)'), []);
});

test('analyzeMultiPlatformSearchIntent enables auto Google Search for news, YouTube, social, URLs, and informational questions even without deepThinking', () => {
  const news = analyzeMultiPlatformSearchIntent([
    { role: 'user', content: 'ما هي أحدث أخبار الذكاء الاصطناعي اليوم؟' }
  ]);
  assert.equal(news.useGoogleSearch, true);
  assert.equal(news.useUrlContext, false);
  assert.ok(news.platforms.includes('web'));

  const youtube = analyzeMultiPlatformSearchIntent([
    { role: 'user', content: 'رشح لي فيديو يوتيوب يشرح بناء تطبيق React' }
  ]);
  assert.equal(youtube.useGoogleSearch, true);
  assert.ok(youtube.platforms.includes('youtube'));

  const social = analyzeMultiPlatformSearchIntent([
    { role: 'user', content: 'شنو ترند تويتر وتيك توك اليوم؟' }
  ]);
  assert.equal(social.useGoogleSearch, true);
  assert.ok(social.platforms.includes('social'));

  const withUrl = analyzeMultiPlatformSearchIntent([
    { role: 'user', content: 'لخص لي محتوى هذا الرابط https://openai.com/news' }
  ]);
  assert.equal(withUrl.useGoogleSearch, true);
  assert.equal(withUrl.useUrlContext, true);
  assert.deepEqual(withUrl.urls, ['https://openai.com/news']);

  const greeting = analyzeMultiPlatformSearchIntent([
    { role: 'user', content: 'مرحبا' }
  ]);
  assert.equal(greeting.useGoogleSearch, false);
  assert.equal(greeting.useUrlContext, false);

  const deepThink = analyzeMultiPlatformSearchIntent(
    [{ role: 'user', content: 'حلل هذا الموضوع' }],
    { deepThinking: true }
  );
  assert.equal(deepThink.useGoogleSearch, true);
});

test('buildMultiPlatformSearchDirective mentions requested platforms only when search is active', () => {
  assert.equal(buildMultiPlatformSearchDirective({ useGoogleSearch: false, platforms: [] }), '');
  const dir = buildMultiPlatformSearchDirective({
    useGoogleSearch: true,
    platforms: ['youtube', 'social', 'web']
  });
  assert.ok(dir.includes('YouTube'));
  assert.ok(dir.includes('Twitter/X'));
  assert.ok(dir.includes('جوجل'));
});

test('classifySourcePlatform identifies YouTube, social platforms, Google Maps, and web domains accurately', () => {
  assert.deepEqual(classifySourcePlatform('https://www.youtube.com/watch?v=123', 'Video'), {
    id: 'youtube',
    label: 'YouTube'
  });
  assert.deepEqual(classifySourcePlatform('https://x.com/OpenAI/status/1', 'Post'), {
    id: 'x',
    label: 'X'
  });
  assert.deepEqual(classifySourcePlatform('https://www.tiktok.com/@user/video/1', 'TikTok'), {
    id: 'tiktok',
    label: 'TikTok'
  });
  assert.deepEqual(classifySourcePlatform('https://www.instagram.com/p/abc', 'IG'), {
    id: 'instagram',
    label: 'Instagram'
  });
  assert.deepEqual(classifySourcePlatform('https://www.reddit.com/r/technology', 'Reddit'), {
    id: 'reddit',
    label: 'Reddit'
  });
  assert.deepEqual(classifySourcePlatform('https://maps.google.com/?cid=1', 'Place'), {
    id: 'maps',
    label: 'Google Maps'
  });
  assert.deepEqual(
    classifySourcePlatform('https://vertexaisearch.cloud.google.com/grounding-api-redirect/abc', 'bbc.com'),
    { id: 'web', label: 'bbc.com' }
  );
  assert.deepEqual(classifySourcePlatform('https://developer.mozilla.org/en-US/', 'MDN'), {
    id: 'web',
    label: 'developer.mozilla.org'
  });
});
