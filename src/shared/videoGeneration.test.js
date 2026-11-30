import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_VIDEO_ASPECT_RATIO,
  DEFAULT_VIDEO_DURATION,
  VIDEO_MODEL_ID,
  VIDEO_POLL_INTERVAL_MS,
  buildVideoInteractionInput,
  extractImageAttachmentForVideo,
  extractVideoFromInteraction,
  formatVideoElapsedTime,
  normalizeVideoAspectRatio,
  normalizeVideoDuration,
  sanitizeVideoTask
} from './videoGeneration.js';

test('uses gemini-omni-1.2-flash and 10-second polling defaults', () => {
  assert.equal(VIDEO_MODEL_ID, 'gemini-omni-1.2-flash');
  assert.equal(VIDEO_POLL_INTERVAL_MS, 10000);
  assert.equal(DEFAULT_VIDEO_ASPECT_RATIO, '16:9');
  assert.equal(DEFAULT_VIDEO_DURATION, '10s');
});

test('normalizes aspect ratio and duration strictly', () => {
  assert.equal(normalizeVideoAspectRatio('9:16'), '9:16');
  assert.equal(normalizeVideoAspectRatio('16:9'), '16:9');
  assert.equal(normalizeVideoAspectRatio('4:3'), '16:9');

  assert.equal(normalizeVideoDuration('5s'), '5s');
  assert.equal(normalizeVideoDuration('8s'), '8s');
  assert.equal(normalizeVideoDuration('10s'), '10s');
  assert.equal(normalizeVideoDuration('15s'), '15s');
  assert.equal(normalizeVideoDuration(7), '7s');
  assert.equal(normalizeVideoDuration(25), '15s');
  assert.equal(normalizeVideoDuration('invalid'), '10s');
});

test('extracts base64 image attachment and skips non-image files', () => {
  const sampleBase64 = 'A'.repeat(40);
  const extracted = extractImageAttachmentForVideo([
    { name: 'doc.pdf', mimeType: 'application/pdf', data: `data:application/pdf;base64,${sampleBase64}` },
    { name: 'frame.png', mimeType: 'image/png', data: `data:image/png;base64,${sampleBase64}` }
  ]);
  assert.deepEqual(extracted, {
    mimeType: 'image/png',
    data: sampleBase64,
    name: 'frame.png'
  });

  assert.equal(extractImageAttachmentForVideo([
    { name: 'doc.pdf', mimeType: 'application/pdf', data: 'data:application/pdf;base64,AAAA' }
  ]), null);
});

test('builds text-to-video and image-to-video interaction inputs accurately', () => {
  const textOnly = buildVideoInteractionInput({ prompt: '  Sunset over Tigris river  ' });
  assert.equal(textOnly, 'Sunset over Tigris river');

  const sampleBase64 = 'B'.repeat(40);
  const withImage = buildVideoInteractionInput({
    prompt: 'Gentle waves moving',
    image: { mimeType: 'image/jpeg', data: sampleBase64 }
  });
  assert.ok(Array.isArray(withImage));
  assert.equal(withImage.length, 2);
  assert.deepEqual(withImage[0], {
    type: 'image',
    mime_type: 'image/jpeg',
    data: sampleBase64
  });
  assert.deepEqual(withImage[1], {
    type: 'text',
    text: 'Gentle waves moving'
  });
});

test('extracts video data or uri from output_video and model_output steps', () => {
  assert.deepEqual(
    extractVideoFromInteraction({
      output_video: { data: 'QUJD', mime_type: 'video/mp4' }
    }),
    { data: 'QUJD', uri: '', mimeType: 'video/mp4' }
  );

  assert.deepEqual(
    extractVideoFromInteraction({
      steps: [
        { type: 'thought', summary: [{ type: 'text', text: 'thinking' }] },
        {
          type: 'model_output',
          content: [{ type: 'video', uri: 'https://example.com/v.mp4', mime_type: 'video/mp4' }]
        }
      ]
    }),
    { data: '', uri: 'https://example.com/v.mp4', mimeType: 'video/mp4' }
  );
});

test('formats elapsed time and sanitizes videoTask safely for Firestore', () => {
  assert.equal(formatVideoElapsedTime(0), '00:00');
  assert.equal(formatVideoElapsedTime(65000), '01:05');

  const firestoreSafe = sanitizeVideoTask({
    interactionId: 'int_123456',
    prompt: 'Ocean waves',
    aspectRatio: '9:16',
    duration: '8s',
    status: 'completed',
    videoUrl: 'blob:http://localhost:3000/abc-123',
    hasImageInput: true,
    pollCount: 4
  }, { forFirestore: true });

  assert.equal(firestoreSafe.interactionId, 'int_123456');
  assert.equal(firestoreSafe.aspectRatio, '9:16');
  assert.equal(firestoreSafe.duration, '8s');
  assert.equal('videoUrl' in firestoreSafe, false);
});
