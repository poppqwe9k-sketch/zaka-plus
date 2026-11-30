import test from 'node:test';
import assert from 'node:assert/strict';
import {
  YOUTUBE_ERROR_MESSAGES_AR,
  YOUTUBE_SUMMARY_MODES,
  buildYouTubeSummaryPrompt,
  buildYouTubeSystemDirective,
  classifyYouTubeVideoError,
  detectYouTubeLinkInText,
  findActiveYouTubeUrlInMessages,
  validateAndNormalizeYouTubeUrl
} from './youtubeSummary.js';

test('validateAndNormalizeYouTubeUrl normalizes watch, youtu.be, shorts, and live URLs and rejects invalid ones', () => {
  const watch = validateAndNormalizeYouTubeUrl('https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=42s');
  assert.equal(watch.valid, true);
  assert.equal(watch.videoId, 'dQw4w9WgXcQ');
  assert.equal(watch.canonicalUrl, 'https://www.youtube.com/watch?v=dQw4w9WgXcQ');

  const shortLink = validateAndNormalizeYouTubeUrl('https://youtu.be/aqz-KE-bpKQ?si=abc');
  assert.equal(shortLink.valid, true);
  assert.equal(shortLink.canonicalUrl, 'https://www.youtube.com/watch?v=aqz-KE-bpKQ');

  const shorts = validateAndNormalizeYouTubeUrl('https://youtube.com/shorts/M7lc1UVf-VE');
  assert.equal(shorts.valid, true);
  assert.equal(shorts.isShorts, true);
  assert.equal(shorts.canonicalUrl, 'https://www.youtube.com/watch?v=M7lc1UVf-VE');

  const badId = validateAndNormalizeYouTubeUrl('https://www.youtube.com/watch?v=short');
  assert.equal(badId.valid, false);
  assert.equal(badId.errorCode, 'INVALID_YOUTUBE_URL');
  assert.equal(badId.errorMessage, YOUTUBE_ERROR_MESSAGES_AR.INVALID_YOUTUBE_URL);

  const channelUrl = validateAndNormalizeYouTubeUrl('https://www.youtube.com/@GoogleDevelopers');
  assert.equal(channelUrl.valid, false);
  assert.equal(channelUrl.errorCode, 'INVALID_YOUTUBE_URL');
});

test('detectYouTubeLinkInText detects pasted YouTube links and separates custom user notes', () => {
  const detected = detectYouTubeLinkInText('ركز على الجزء التقني https://youtu.be/dQw4w9WgXcQ');
  assert.equal(detected.hasYouTubeLink, true);
  assert.equal(detected.valid, true);
  assert.equal(detected.canonicalUrl, 'https://www.youtube.com/watch?v=dQw4w9WgXcQ');
  assert.equal(detected.remainingText, 'ركز على الجزء التقني');

  const broken = detectYouTubeLinkInText('شوف https://youtube.com/watch?v=123');
  assert.equal(broken.hasYouTubeLink, true);
  assert.equal(broken.valid, false);
  assert.equal(broken.errorCode, 'INVALID_YOUTUBE_URL');

  const none = detectYouTubeLinkInText('مرحبا كيف حالك اليوم؟');
  assert.equal(none.hasYouTubeLink, false);
});

test('supports all 4 required YouTube summary modes and builds prompts and directives', () => {
  assert.deepEqual(
    YOUTUBE_SUMMARY_MODES.map((m) => m.id),
    ['short', 'key_points', 'qa', 'timestamps']
  );

  const tsPrompt = buildYouTubeSummaryPrompt({
    mode: 'timestamps',
    canonicalUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
    langCode: 'ar'
  });
  assert.match(tsPrompt, /الطوابع الزمنية/);
  assert.match(tsPrompt, /youtube\.com\/watch\?v=dQw4w9WgXcQ/);

  const qaDirective = buildYouTubeSystemDirective('qa', false);
  assert.match(qaDirective, /fileData/);
  assert.match(qaDirective, /الأسئلة/);

  const followUpDirective = buildYouTubeSystemDirective('short', true);
  assert.match(followUpDirective, /متابعة/);
});

test('findActiveYouTubeUrlInMessages recovers video URL from prior messages or sources for follow-up questions', () => {
  const msgs = [
    { role: 'user', content: 'لخص الفيديو https://youtu.be/dQw4w9WgXcQ' },
    { role: 'assistant', content: 'ملخص قصير...' },
    { role: 'user', content: 'ما هي الفكرة الثانية؟' }
  ];
  assert.equal(findActiveYouTubeUrlInMessages(msgs), 'https://www.youtube.com/watch?v=dQw4w9WgXcQ');

  const sourceMsgs = [
    { role: 'user', content: 'لخص لي هذا' },
    { role: 'assistant', content: 'الملخص', sources: [{ title: 'YouTube', uri: 'https://www.youtube.com/watch?v=M7lc1UVf-VE' }] }
  ];
  assert.equal(findActiveYouTubeUrlInMessages(sourceMsgs), 'https://www.youtube.com/watch?v=M7lc1UVf-VE');
});

test('classifyYouTubeVideoError maps private, too-long, and invalid-link errors to Arabic without masking API key errors', () => {
  const priv = classifyYouTubeVideoError({ status: 403, message: 'Video is private or unavailable' });
  assert.equal(priv.code, 'VIDEO_PRIVATE_OR_UNAVAILABLE');
  assert.match(priv.message, /خاص/);

  const longErr = classifyYouTubeVideoError({ status: 400, message: 'The input video exceeds the maximum token count limit (video too long)' });
  assert.equal(longErr.code, 'VIDEO_TOO_LONG');
  assert.match(longErr.message, /طويل جداً/);

  const invalidErr = classifyYouTubeVideoError({ status: 400, message: 'Invalid fileUri provided for YouTube video' });
  assert.equal(invalidErr.code, 'INVALID_YOUTUBE_URL');
  assert.match(invalidErr.message, /رابط يوتيوب غير صحيح/);

  const apiKeyErr = classifyYouTubeVideoError({ status: 403, message: 'API key not valid' });
  assert.equal(apiKeyErr, null);
});
